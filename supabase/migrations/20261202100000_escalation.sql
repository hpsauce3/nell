-- N-010: missed check-in escalation, run by the database on a timer (pg_cron), not by any app.
--
-- Decided 2 Dec 2026: timers in Supabase (pg_cron, no new vendor); data model adds
-- escalation.next_step_at (+ escalation.day) and a notification outbox; push delivery is N-011.
--
-- State machine (HANDOFF §7), default timings from the circle's checkin_by (e.g. 09:15):
--   checkin_by         → 'waiting'          (escalation opened; only circles with a paired phone)
--   +15 min  (09:30)   → 'nudged'           (notification to the caree's phone)
--   +30 min  (09:45)   → 'called'           (automated call: no telephony yet, so recorded and skipped)
--   +45 min  (10:00)   → 'circle_alerted'   (notification to every active family member)
--   any time a carer   → 'claimed'          (claim_escalation; others are told who)
--   check-in arrives   → 'resolved'         (trigger on check_in; family told if they'd been alerted)
--   claimer records    → 'resolved'         (resolve_escalation)
--
-- Notifications carry a kind and parameters, never sentences: apps and the N-011 push sender render
-- them through @nell/copy (CLAUDE.md non-negotiable 7).

create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Data model (approved 2 Dec 2026)
-- ---------------------------------------------------------------------------
alter table public.escalation
  add column next_step_at timestamptz,
  add column day date;                                  -- the circle-local day a missed check-in is for

create unique index escalation_missed_checkin_once_a_day
  on public.escalation (circle_id, day) where kind = 'missed_checkin';
create index escalation_due_idx on public.escalation (next_step_at) where next_step_at is not null;

create table public.notification (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  escalation_id uuid references public.escalation on delete cascade,
  recipient_person_id uuid references public.person on delete cascade,
  recipient_device_id uuid references public.caree_device on delete cascade,
  kind text not null check (kind in ('checkin_nudge', 'missed_checkin_alert', 'escalation_claimed', 'escalation_resolved')),
  params jsonb not null default '{}'::jsonb,           -- e.g. {"caree_label":"Mum","claimer_label":"Sarah"}
  created_at timestamptz not null default now(),
  sent_at timestamptz,                                  -- set by the push sender (N-011)
  read_at timestamptz,
  check (recipient_person_id is not null or recipient_device_id is not null)
);
create index notification_person_idx on public.notification (recipient_person_id, created_at desc);
create index notification_device_idx on public.notification (recipient_device_id, created_at desc);
create index notification_unsent_idx on public.notification (created_at) where sent_at is null;

alter table public.notification enable row level security;

create policy "recipients see their own notifications" on public.notification
  for select to authenticated
  using (
    (recipient_person_id is not null and recipient_person_id = private.current_person_id())
    or (recipient_device_id is not null
        and recipient_device_id = nullif((select auth.jwt()) -> 'app_metadata' ->> 'caree_device_id', '')::uuid
        and private.is_caree_device(circle_id))
  );

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function private.step_after(p_step public.escalation_state)
returns interval
language sql immutable set search_path = ''
as $$
  -- How long after the check-in time each step happens. One place to change the timings.
  select case p_step
    when 'waiting' then interval '15 minutes'         -- → nudged
    when 'nudged' then interval '30 minutes'          -- → called
    when 'called' then interval '45 minutes'          -- → circle_alerted
  end
$$;

create function private.caree_label(p_circle_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(cm.display_label, p.display_name)
  from public.circle_member cm join public.person p on p.id = cm.person_id
  where cm.circle_id = p_circle_id and cm.role = 'caree'
  limit 1
$$;

create function private.member_label(p_circle_id uuid, p_person_id uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select cm.display_label from public.circle_member cm
      where cm.circle_id = p_circle_id and cm.person_id = p_person_id limit 1),
    (select p.display_name from public.person p where p.id = p_person_id))
$$;

-- Notify every active family member of a circle (optionally except one person).
create function private.notify_family(p_circle_id uuid, p_escalation_id uuid, p_kind text, p_params jsonb,
                                      p_except uuid default null)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notification (circle_id, escalation_id, recipient_person_id, kind, params)
  select p_circle_id, p_escalation_id, cm.person_id, p_kind, p_params
  from public.circle_member cm
  where cm.circle_id = p_circle_id
    and cm.status = 'active'
    and cm.role in ('family_owner', 'family')
    and cm.person_id is not null
    and cm.person_id is distinct from p_except
$$;

-- ---------------------------------------------------------------------------
-- advance_escalations(now) — the timer. pg_cron calls it every minute; tests pass a time.
-- Idempotent: running it twice at the same moment changes nothing the second time.
-- ---------------------------------------------------------------------------
create function private.advance_escalations(p_now timestamptz default now())
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_changes integer := 0;
  r record;
  v_next public.escalation_state;
begin
  -- 1. Open today's escalation for circles past their check-in time with no check-in yet.
  --    Only circles whose caree has a paired, unrevoked phone (otherwise she can't check in).
  for r in
    select c.id as circle_id,
           (p_now at time zone c.timezone)::date as day,
           ((p_now at time zone c.timezone)::date + c.checkin_by) at time zone c.timezone as due
    from public.circle c
    where (p_now at time zone c.timezone)::time >= c.checkin_by
      and exists (select 1 from public.caree_device d where d.circle_id = c.id and d.revoked_at is null)
      and not exists (select 1 from public.check_in ci
                      where ci.circle_id = c.id and ci.day = (p_now at time zone c.timezone)::date)
      and not exists (select 1 from public.escalation e
                      where e.circle_id = c.id and e.kind = 'missed_checkin'
                        and e.day = (p_now at time zone c.timezone)::date)
  loop
    insert into public.escalation (circle_id, kind, state, day, started_at, next_step_at)
    values (r.circle_id, 'missed_checkin', 'waiting', r.day, p_now, r.due + private.step_after('waiting'));
    insert into public.audit_event (circle_id, action, object_type, reason)
    values (r.circle_id, 'escalation_waiting', 'escalation', 'missed check-in window ' || r.day);
    v_changes := v_changes + 1;
  end loop;

  -- 2. Move due escalations on one step at a time (a long gap catches up one step per minute).
  for r in
    select e.*, c.checkin_by, c.timezone
    from public.escalation e join public.circle c on c.id = e.circle_id
    where e.kind = 'missed_checkin'
      and e.state in ('waiting', 'nudged', 'called')
      and e.next_step_at is not null and e.next_step_at <= p_now
    for update of e
  loop
    v_next := case r.state when 'waiting' then 'nudged' when 'nudged' then 'called' else 'circle_alerted' end;

    update public.escalation
       set state = v_next,
           next_step_at = case when v_next = 'circle_alerted' then null
                               else ((r.day + r.checkin_by) at time zone r.timezone) + private.step_after(v_next) end
     where id = r.id;

    if v_next = 'nudged' then
      insert into public.notification (circle_id, escalation_id, recipient_device_id, kind, params)
      select r.circle_id, r.id, d.id, 'checkin_nudge', '{}'::jsonb
      from public.caree_device d where d.circle_id = r.circle_id and d.revoked_at is null;
    elsif v_next = 'circle_alerted' then
      perform private.notify_family(r.circle_id, r.id, 'missed_checkin_alert',
                                    jsonb_build_object('caree_label', private.caree_label(r.circle_id)));
    end if;

    insert into public.audit_event (circle_id, action, object_type, object_id, reason)
    values (r.circle_id, 'escalation_' || v_next, 'escalation', r.id,
            case when v_next = 'called' then 'automated call skipped: no telephony yet (Phase 2)'
                 else 'missed check-in ' || r.day end);
    v_changes := v_changes + 1;
  end loop;

  return v_changes;
end;
$$;

-- ---------------------------------------------------------------------------
-- claim_escalation — "I'll call her now". Family or assigned agency staff; first claim wins.
-- ---------------------------------------------------------------------------
create function public.claim_escalation(p_escalation_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_e public.escalation;
  v_person uuid := private.current_person_id();
begin
  select * into v_e from public.escalation where id = p_escalation_id for update;
  if v_e.id is null or v_person is null
     or not (private.is_family(v_e.circle_id) or private.is_assigned_agency_staff(v_e.circle_id)) then
    raise exception 'escalation not found' using errcode = '42501';
  end if;
  if v_e.state in ('claimed', 'resolved') then
    raise exception 'already % ', v_e.state using errcode = '22023';
  end if;

  update public.escalation set state = 'claimed', claimed_by = v_person, next_step_at = null
   where id = v_e.id;

  perform private.notify_family(v_e.circle_id, v_e.id, 'escalation_claimed',
    jsonb_build_object('caree_label', private.caree_label(v_e.circle_id),
                       'claimer_label', private.member_label(v_e.circle_id, v_person)),
    v_person);

  insert into public.audit_event (circle_id, actor_id, action, object_type, object_id)
  values (v_e.circle_id, v_person, 'escalation_claimed', 'escalation', v_e.id);
end;
$$;

-- ---------------------------------------------------------------------------
-- resolve_escalation — the claimer (or any family member) records how it ended.
-- ---------------------------------------------------------------------------
create function public.resolve_escalation(p_escalation_id uuid, p_outcome text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_e public.escalation;
  v_person uuid := private.current_person_id();
  v_outcome text := nullif(btrim(p_outcome), '');
begin
  select * into v_e from public.escalation where id = p_escalation_id for update;
  if v_e.id is null or v_person is null
     or not (private.is_family(v_e.circle_id) or v_e.claimed_by = v_person) then
    raise exception 'escalation not found' using errcode = '42501';
  end if;
  if v_e.state = 'resolved' then
    return;                                             -- already done (e.g. she checked in meanwhile)
  end if;
  if v_outcome is null or length(v_outcome) > 200 then
    raise exception 'an outcome of 1 to 200 characters is required' using errcode = '22023';
  end if;

  update public.escalation
     set state = 'resolved', outcome = v_outcome, resolved_at = now(), next_step_at = null
   where id = v_e.id;

  perform private.notify_family(v_e.circle_id, v_e.id, 'escalation_resolved',
    jsonb_build_object('caree_label', private.caree_label(v_e.circle_id),
                       'resolver_label', private.member_label(v_e.circle_id, v_person),
                       'outcome', v_outcome),
    v_person);

  insert into public.audit_event (circle_id, actor_id, action, object_type, object_id, reason)
  values (v_e.circle_id, v_person, 'escalation_resolved', 'escalation', v_e.id, v_outcome);
end;
$$;

-- ---------------------------------------------------------------------------
-- A check-in (any way it arrives) resolves that day's escalation.
-- ---------------------------------------------------------------------------
create function private.resolve_escalation_on_check_in()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
begin
  for r in
    update public.escalation
       set state = 'resolved', outcome = 'checked_in', resolved_at = now(), next_step_at = null
     where circle_id = new.circle_id and kind = 'missed_checkin' and day = new.day and state <> 'resolved'
    returning id
  loop
    insert into public.audit_event (circle_id, action, object_type, object_id, reason)
    values (new.circle_id, 'escalation_resolved', 'escalation', r.id, 'late check-in');
  end loop;

  -- Tell the family only if they had already been alerted or someone had claimed it.
  if exists (select 1 from public.notification n
             join public.escalation e on e.id = n.escalation_id
             where e.circle_id = new.circle_id and e.day = new.day and e.kind = 'missed_checkin'
               and n.kind in ('missed_checkin_alert', 'escalation_claimed')) then
    perform private.notify_family(new.circle_id,
      (select e.id from public.escalation e
        where e.circle_id = new.circle_id and e.day = new.day and e.kind = 'missed_checkin'),
      'escalation_resolved',
      jsonb_build_object('caree_label', private.caree_label(new.circle_id), 'outcome', 'checked_in'));
  end if;
  return new;
end;
$$;

create trigger check_in_resolves_escalation
  after insert or update on public.check_in
  for each row execute function private.resolve_escalation_on_check_in();

-- ---------------------------------------------------------------------------
-- checkin_status gains the escalation (state, id, who claimed it) for the carer's Today.
-- ---------------------------------------------------------------------------
drop function public.checkin_status(uuid);
create function public.checkin_status(p_circle_id uuid)
returns table (
  state text, mood public.mood, checked_in_at timestamptz, checkin_by time, timezone text,
  escalation_id uuid, escalation_state public.escalation_state, claimed_by_label text, claimed_by_me boolean
)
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
    c.timezone,
    e.id,
    e.state,
    case when e.claimed_by is not null then private.member_label(c.id, e.claimed_by) end,
    coalesce(e.claimed_by = private.current_person_id(), false)
  from public.circle c
  left join public.check_in ci
    on ci.circle_id = c.id and ci.day = (now() at time zone c.timezone)::date
  left join public.escalation e
    on e.circle_id = c.id and e.kind = 'missed_checkin' and e.day = (now() at time zone c.timezone)::date
  where c.id = p_circle_id
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.checkin_status(uuid) from public, anon;
grant execute on function public.checkin_status(uuid) to authenticated;
revoke all on function public.claim_escalation(uuid) from public, anon;
grant execute on function public.claim_escalation(uuid) to authenticated;
revoke all on function public.resolve_escalation(uuid, text) from public, anon;
grant execute on function public.resolve_escalation(uuid, text) to authenticated;
revoke all on function private.advance_escalations(timestamptz) from public, anon, authenticated;
revoke all on function private.notify_family(uuid, uuid, text, jsonb, uuid) from public, anon, authenticated;
revoke all on function private.resolve_escalation_on_check_in() from public, anon, authenticated;
revoke all on function private.step_after(public.escalation_state) from public, anon;
grant execute on function private.member_label(uuid, uuid) to authenticated;  -- used by checkin_status (invoker)
revoke all on function private.caree_label(uuid) from public, anon;

-- ---------------------------------------------------------------------------
-- The timer: every minute. Safe to re-run this migration's schedule call (unschedule first).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from cron.job where jobname = 'nell-advance-escalations') then
    perform cron.unschedule('nell-advance-escalations');
  end if;
  perform cron.schedule('nell-advance-escalations', '* * * * *', 'select private.advance_escalations()');
end
$$;

-- Live updates.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.escalation, public.notification;
  end if;
end
$$;
