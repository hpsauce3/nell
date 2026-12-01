-- N-003: who can see what (docs/HANDOFF.md §6 "RLS rules").
--
-- Model
--   * Carers are auth users linked to a `person` row (person.auth_user_id).
--   * A caree's phone is identified by `app_metadata.caree_device_id` in its JWT. Only the server
--     can set app_metadata (users cannot edit it), and the device row must not be revoked, so a
--     revoked phone loses access immediately even while its JWT is still valid. How the claim is
--     issued is N-006 (pairing).
--   * Policies here are READ-ONLY. Every write goes through SQL functions (RPC) in later tickets
--     (add_task, tick_task, submit_check_in, ...), so clients have no direct insert/update/delete.
--   * `conversation` has no policies and no client privileges: service role only.
--
-- Helpers live in schema `private`, which is not exposed through the API, and are
-- SECURITY DEFINER so policies can consult membership tables without recursing through RLS.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------
create function private.current_person_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.id from public.person p where p.auth_user_id = (select auth.uid())
$$;

-- The circle the calling caree device belongs to, or null (not a device, unknown, or revoked).
create function private.current_device_circle_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select d.circle_id
  from public.caree_device d
  where d.id = nullif((select auth.jwt()) -> 'app_metadata' ->> 'caree_device_id', '')::uuid
    and d.revoked_at is null
$$;

-- ---------------------------------------------------------------------------
-- Circle access
-- ---------------------------------------------------------------------------
create function private.is_caree_device(p_circle_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_device_circle_id() = p_circle_id, false)
$$;

-- Active family member (family_owner or family) of the circle.
create function private.is_family(p_circle_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.circle_member cm
    where cm.circle_id = p_circle_id
      and cm.person_id = private.current_person_id()
      and cm.status = 'active'
      and cm.role in ('family_owner', 'family')
  )
$$;

create function private.is_family_owner(p_circle_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.circle_member cm
    where cm.circle_id = p_circle_id
      and cm.person_id = private.current_person_id()
      and cm.status = 'active'
      and cm.role = 'family_owner'
  )
$$;

-- Organisations through which the caller works on this circle: the org is an ACTIVE agency
-- member of the circle (the caree has agreed), the caller belongs to that org, and the caller
-- is assigned to the circle.
create function private.my_agency_orgs(p_circle_id uuid)
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select cm.organisation_id
  from public.agency_assignment aa
  join public.circle_member cm
    on cm.circle_id = aa.circle_id
   and cm.role = 'agency'
   and cm.status = 'active'
   and cm.organisation_id is not null
  join public.workspace_member wm
    on wm.workspace_id = cm.organisation_id
   and wm.person_id = aa.person_id
  where aa.circle_id = p_circle_id
    and aa.person_id = private.current_person_id()
$$;

create function private.is_assigned_agency_staff(p_circle_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from private.my_agency_orgs(p_circle_id))
$$;

-- The caller's role in the circle: 'caree' (device), 'family_owner', 'family', 'agency', or null.
create function private.circle_role_of(p_circle_id uuid)
returns public.circle_role
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    case when private.is_caree_device(p_circle_id) then 'caree'::public.circle_role end,
    (select cm.role from public.circle_member cm
      where cm.circle_id = p_circle_id
        and cm.person_id = private.current_person_id()
        and cm.status = 'active'
        and cm.role in ('family_owner', 'family')
      order by cm.role
      limit 1),
    case when private.is_assigned_agency_staff(p_circle_id) then 'agency'::public.circle_role end
  )
$$;

create function private.is_circle_member(p_circle_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.circle_role_of(p_circle_id) is not null
$$;

-- ---------------------------------------------------------------------------
-- Workspaces
-- ---------------------------------------------------------------------------
create function private.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_member wm
    where wm.workspace_id = p_workspace_id and wm.person_id = private.current_person_id()
  )
$$;

create function private.is_org_admin(p_workspace_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workspace_member wm
    where wm.workspace_id = p_workspace_id
      and wm.person_id = private.current_person_id()
      and wm.role in ('owner', 'admin')
  )
$$;

-- Your own workspaces, plus any organisation that is a member of a circle you are family in
-- or the caree device of (so "Brightside visit" can be labelled).
create function private.can_see_workspace(p_workspace_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_workspace_member(p_workspace_id)
      or exists (
        select 1 from public.circle_member cm
        where cm.organisation_id = p_workspace_id
          and (private.is_family(cm.circle_id) or private.is_caree_device(cm.circle_id))
      )
$$;

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create function private.can_see_person(p_person_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select
    -- yourself
    p_person_id = private.current_person_id()
    -- people in circles you are family in, or the caree device of
    or exists (
      select 1 from public.circle_member cm
      where cm.person_id = p_person_id
        and (private.is_family(cm.circle_id) or private.is_caree_device(cm.circle_id))
    )
    -- agency staff assigned to circles you are family in
    or exists (
      select 1 from public.agency_assignment aa
      where aa.person_id = p_person_id and private.is_family(aa.circle_id)
    )
    -- colleagues in your workspaces
    or exists (
      select 1 from public.workspace_member wm
      where wm.person_id = p_person_id and private.is_workspace_member(wm.workspace_id)
    )
    -- the caree of a circle you are assigned to as agency staff
    or exists (
      select 1 from public.circle c
      where c.caree_id = p_person_id and private.is_assigned_agency_staff(c.id)
    )
$$;

-- ---------------------------------------------------------------------------
-- Tasks agency staff may see: today's (in the circle's timezone), or set by their own agency.
-- ---------------------------------------------------------------------------
create function private.agency_can_see_task(p_circle_id uuid, p_due_at timestamptz, p_source public.task_source, p_created_by uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_assigned_agency_staff(p_circle_id) and (
    exists (
      select 1 from public.circle c
      where c.id = p_circle_id
        and (p_due_at at time zone c.timezone)::date = (now() at time zone c.timezone)::date
    )
    or (
      p_source = 'agency'
      and exists (
        select 1 from public.workspace_member wm
        where wm.person_id = p_created_by
          and wm.workspace_id in (select private.my_agency_orgs(p_circle_id))
      )
    )
  )
$$;

-- Only signed-in clients (whose policies call these) may execute the helpers.
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Policies (SELECT only; writes are RPC-only)
-- ---------------------------------------------------------------------------
create policy "see people you share a circle or workspace with" on public.person
  for select to authenticated using (private.can_see_person(id));

create policy "see your workspaces and agencies in your circles" on public.workspace
  for select to authenticated using (private.can_see_workspace(id));

create policy "see members of your workspaces" on public.workspace_member
  for select to authenticated using (private.is_workspace_member(workspace_id));

create policy "family, assigned agency staff and the caree device see the circle" on public.circle
  for select to authenticated using (private.is_circle_member(id));

create policy "family and the caree device see circle members" on public.circle_member
  for select to authenticated
  using (private.is_family(circle_id) or private.is_caree_device(circle_id));

create policy "family see assignments; staff see their own" on public.agency_assignment
  for select to authenticated
  using (private.is_family(circle_id) or person_id = private.current_person_id());

create policy "a caree device sees its own row" on public.caree_device
  for select to authenticated
  using (id = nullif((select auth.jwt()) -> 'app_metadata' ->> 'caree_device_id', '')::uuid
         and revoked_at is null);

create policy "family and the caree device see consent settings" on public.consent_setting
  for select to authenticated
  using (private.is_family(circle_id) or private.is_caree_device(circle_id));

create policy "family and the caree device see all tasks" on public.task
  for select to authenticated
  using (private.is_family(circle_id) or private.is_caree_device(circle_id));

create policy "agency staff see today's tasks and their agency's tasks" on public.task
  for select to authenticated
  using (private.agency_can_see_task(circle_id, due_at, source, created_by));

create policy "family, agency staff and the caree device see check-ins" on public.check_in
  for select to authenticated using (private.is_circle_member(circle_id));

create policy "family and assigned agency staff see escalations" on public.escalation
  for select to authenticated
  using (private.is_family(circle_id) or private.is_assigned_agency_staff(circle_id));

-- Raised items exist only where consent allowed sharing (tell / ask_first + yes), so family
-- may read them all. Agency staff get none until a consent topic grants it.
create policy "family see raised items" on public.raised_item
  for select to authenticated using (private.is_family(circle_id));

create policy "family see follow-ups" on public.follow_up
  for select to authenticated using (private.is_family(circle_id));

create policy "family owner sees the circle's audit trail; org admins see their org's" on public.audit_event
  for select to authenticated
  using (
    (circle_id is not null and private.is_family_owner(circle_id))
    or (workspace_id is not null and private.is_org_admin(workspace_id))
  );

-- conversation: intentionally no policy (service role only; privileges revoked in init).

-- ---------------------------------------------------------------------------
-- Supabase's auto-RLS event-trigger function (exists on hosted projects, not locally).
-- Event triggers don't need EXECUTE, so revoking it from clients only removes the API surface.
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
