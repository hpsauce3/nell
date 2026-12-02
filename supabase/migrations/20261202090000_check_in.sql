-- N-009: morning check-in.
--
-- Consent (decided 2 Dec 2026): every circle gets consent settings for all four topics at 'ask_first',
-- marked not yet approved by the caree. A 'Not so good' check-in asks her "Shall I let … know?" and only
-- her yes creates a raised_item, which references the consent_setting that allowed it.
--
-- submit_check_in(mood, share_low?, low_title?) → check_in id     (caree phone only, method 'tap')
--   * one check-in per circle per day (circle timezone); a second tap the same day updates the mood
--   * mood 'low' + share_low = true + consent allows ('tell', or 'ask_first' with that yes) → raised_item,
--     once per day; 'private' never shares
--   * audit_event for the check-in and for any raised item
-- checkin_status(circle) → today's state for the carer's status card (security invoker: RLS applies)
-- Realtime: check_in and raised_item join the publication.

-- ---------------------------------------------------------------------------
-- Default consent for circles that already exist (created before this migration).
-- ---------------------------------------------------------------------------
insert into public.consent_setting (circle_id, topic, level, version, proposed_by)
select c.id, t, 'ask_first', 1,
       (select cm.person_id from public.circle_member cm
         where cm.circle_id = c.id and cm.role = 'family_owner' limit 1)
from public.circle c
cross join unnest(enum_range(null::public.consent_topic)) as t
where not exists (select 1 from public.consent_setting cs where cs.circle_id = c.id and cs.topic = t);

-- ---------------------------------------------------------------------------
-- create_circle_for_caree: as before, plus the default consent settings.
-- ---------------------------------------------------------------------------
create or replace function public.create_circle_for_caree(
  p_carer_name text,
  p_caree_name text,
  p_caree_label text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_carer_name text := nullif(btrim(p_carer_name), '');
  v_caree_name text := nullif(btrim(p_caree_name), '');
  v_caree_label text := coalesce(nullif(btrim(p_caree_label), ''), nullif(btrim(p_caree_name), ''));
  v_person_id uuid;
  v_workspace_id uuid;
  v_caree_id uuid;
  v_circle_id uuid;
begin
  if v_uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if (auth.jwt() -> 'app_metadata' ->> 'caree_device_id') is not null then
    raise exception 'a caree device cannot create circles' using errcode = '42501';
  end if;
  -- N-006: anonymous sessions are caree phones being paired, never carers.
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'sign in with email to set up a circle' using errcode = '42501';
  end if;
  if v_carer_name is null or v_caree_name is null then
    raise exception 'names are required' using errcode = '22023';
  end if;
  if length(v_carer_name) > 80 or length(v_caree_name) > 80 or length(v_caree_label) > 80 then
    raise exception 'names must be 80 characters or fewer' using errcode = '22023';
  end if;

  -- The carer
  select id into v_person_id from public.person where auth_user_id = v_uid;
  if v_person_id is null then
    insert into public.person (auth_user_id, display_name)
    values (v_uid, v_carer_name)
    returning id into v_person_id;
  end if;

  -- Their personal workspace (the family)
  select w.id into v_workspace_id
  from public.workspace w
  join public.workspace_member wm on wm.workspace_id = w.id
  where w.type = 'personal' and wm.person_id = v_person_id and wm.role = 'owner'
  order by w.created_at
  limit 1;
  if v_workspace_id is null then
    insert into public.workspace (type, name)
    values ('personal', v_carer_name)
    returning id into v_workspace_id;
    insert into public.workspace_member (workspace_id, person_id, role)
    values (v_workspace_id, v_person_id, 'owner');
  end if;

  -- The caree and their circle
  insert into public.person (display_name) values (v_caree_name) returning id into v_caree_id;

  insert into public.circle (caree_id, owner_workspace_id)
  values (v_caree_id, v_workspace_id)
  returning id into v_circle_id;

  insert into public.circle_member (circle_id, person_id, role, display_label, status) values
    (v_circle_id, v_caree_id, 'caree', v_caree_label, 'active'),
    (v_circle_id, v_person_id, 'family_owner', v_carer_name, 'active');

  -- N-009: default consent, 'ask first' for every topic, proposed by this carer and not yet
  -- approved by the caree (her onboarding in Phase 1 confirms or changes these).
  insert into public.consent_setting (circle_id, topic, level, version, proposed_by)
  select v_circle_id, t, 'ask_first', 1, v_person_id
  from unnest(enum_range(null::public.consent_topic)) as t;

  insert into public.audit_event (circle_id, workspace_id, actor_id, action, object_type, object_id)
  values (v_circle_id, v_workspace_id, v_person_id, 'create_circle', 'circle', v_circle_id);

  return v_circle_id;
end;
$$;


-- ---------------------------------------------------------------------------
-- The current consent setting for a topic: the highest version.
-- ---------------------------------------------------------------------------
create function private.current_consent(p_circle_id uuid, p_topic public.consent_topic)
returns public.consent_setting
language sql stable security definer set search_path = ''
as $$
  select * from public.consent_setting
  where circle_id = p_circle_id and topic = p_topic
  order by version desc
  limit 1
$$;
revoke all on function private.current_consent(uuid, public.consent_topic) from public, anon;

-- ---------------------------------------------------------------------------
-- submit_check_in
-- ---------------------------------------------------------------------------
create function public.submit_check_in(
  p_mood public.mood,
  p_share_low boolean default false,
  p_low_title text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_circle_id uuid := private.current_device_circle_id();
  v_device uuid;
  v_today date;
  v_check_in uuid;
  v_consent public.consent_setting;
  v_title text := nullif(btrim(p_low_title), '');
  v_raised uuid;
begin
  if v_circle_id is null then
    raise exception 'only the caree''s phone can check in' using errcode = '42501';
  end if;
  if p_mood is null then
    raise exception 'mood is required' using errcode = '22023';
  end if;
  v_device := nullif((select auth.jwt()) -> 'app_metadata' ->> 'caree_device_id', '')::uuid;
  v_today := private.circle_today(v_circle_id);

  insert into public.check_in (circle_id, day, mood, method)
  values (v_circle_id, v_today, p_mood, 'tap')
  on conflict (circle_id, day) do update set mood = excluded.mood, at = now()
  returning id into v_check_in;

  insert into public.audit_event (circle_id, action, object_type, object_id, reason)
  values (v_circle_id, 'check_in', 'check_in', v_check_in, 'mood ' || p_mood || ' (caree phone)');

  if p_mood = 'low' and coalesce(p_share_low, false) then
    if v_title is null or length(v_title) > 200 then
      raise exception 'a title of 1 to 200 characters is needed to share' using errcode = '22023';
    end if;
    v_consent := private.current_consent(v_circle_id, 'mood');
    -- 'tell' or 'ask_first' (her yes is p_share_low) may share; 'private' or missing never does.
    if v_consent.id is not null and v_consent.level in ('tell', 'ask_first')
       and not exists (
         select 1 from public.raised_item ri
         where ri.circle_id = v_circle_id and ri.topic = 'mood'
           and ri.detail = 'check_in:' || v_check_in)
    then
      insert into public.raised_item (circle_id, topic, consent_setting_id, title, detail)
      values (v_circle_id, 'mood', v_consent.id, v_title, 'check_in:' || v_check_in)
      returning id into v_raised;

      insert into public.audit_event (circle_id, action, object_type, object_id, reason)
      values (v_circle_id, 'raise_item', 'raised_item', v_raised,
              'low mood at check-in; consent ' || v_consent.level || ' v' || v_consent.version
              || '; caree said yes on her phone');
    end if;
  end if;

  return v_check_in;
end;
$$;

revoke all on function public.submit_check_in(public.mood, boolean, text) from public, anon;
grant execute on function public.submit_check_in(public.mood, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- checkin_status(circle) — for the carer's Today status card. SECURITY INVOKER: RLS decides.
--   state: 'checked_in' | 'waiting' (before the check-in time) | 'missed' (after it, none yet)
-- ---------------------------------------------------------------------------
create function public.checkin_status(p_circle_id uuid)
returns table (state text, mood public.mood, checked_in_at timestamptz, checkin_by time, timezone text)
language sql stable security invoker set search_path = ''
as $$
  select
    case
      when ci.id is not null then 'checked_in'
      when (now() at time zone c.timezone)::time < c.checkin_by then 'waiting'
      else 'missed'
    end,
    ci.mood,
    ci.at,
    c.checkin_by,
    c.timezone
  from public.circle c
  left join public.check_in ci
    on ci.circle_id = c.id and ci.day = (now() at time zone c.timezone)::date
  where c.id = p_circle_id
$$;

revoke all on function public.checkin_status(uuid) from public, anon;
grant execute on function public.checkin_status(uuid) to authenticated;

-- Live updates for the status card and raised items.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.check_in, public.raised_item;
  end if;
end
$$;
