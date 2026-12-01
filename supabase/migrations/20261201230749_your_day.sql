-- N-007: the caree's day — which tasks are on a given day, and ticking them off.
--
-- task_completion (data model change approved 1 Dec 2026): one row per task per day it was ticked,
-- so repeating tasks ("tablets every day") are done for today only, and carers get a history.
-- task.done_at is still set for one-off tasks.
--
-- Repeat rules: RFC 5545 subset — FREQ=DAILY, and FREQ=WEEKLY with optional BYDAY=MO,TU,…
-- (default: the weekday of due_at). The time of day comes from due_at, in the circle's timezone.

create table public.task_completion (
  task_id uuid not null references public.task on delete cascade,
  day date not null,                                   -- the circle-local day the tick counts for
  circle_id uuid not null references public.circle on delete cascade,
  done_at timestamptz not null default now(),
  done_by_device uuid references public.caree_device on delete set null,
  done_by_person uuid references public.person on delete set null,
  primary key (task_id, day)
);
create index task_completion_circle_day_idx on public.task_completion (circle_id, day);

alter table public.task_completion enable row level security;

create policy "family, assigned agency staff and the caree device see completions" on public.task_completion
  for select to authenticated using (private.is_circle_member(circle_id));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function private.circle_today(p_circle_id uuid)
returns date
language sql stable security definer set search_path = ''
as $$
  select (now() at time zone c.timezone)::date from public.circle c where c.id = p_circle_id
$$;

-- Does this task appear on p_day (circle-local)?
create function private.task_occurs_on(
  p_repeat_rule text, p_due_at timestamptz, p_created_at timestamptz, p_done_at timestamptz,
  p_day date, p_tz text
)
returns boolean
language sql stable set search_path = ''
as $$
  select case
    -- One-off with a date: that day only.
    when p_repeat_rule is null and p_due_at is not null then
      (p_due_at at time zone p_tz)::date = p_day
    -- One-off "anytime": from when it was added until done, then on the day it was done.
    when p_repeat_rule is null then
      (p_created_at at time zone p_tz)::date <= p_day
      and (p_done_at is null or (p_done_at at time zone p_tz)::date = p_day)
    -- Repeating: not before it starts.
    when (coalesce(p_due_at, p_created_at) at time zone p_tz)::date > p_day then false
    when upper(p_repeat_rule) like '%FREQ=DAILY%' then true
    when upper(p_repeat_rule) like '%FREQ=WEEKLY%' then
      upper(substr(to_char(p_day, 'Dy'), 1, 2)) = any (
        coalesce(
          string_to_array(substring(upper(p_repeat_rule) from 'BYDAY=([A-Z,]+)'), ','),
          array[upper(substr(to_char((coalesce(p_due_at, p_created_at) at time zone p_tz)::date, 'Dy'), 1, 2))]
        )
      )
    else false
  end
$$;

-- ---------------------------------------------------------------------------
-- day_tasks(circle, day) — the caree's list for a day, with labels resolved.
-- SECURITY DEFINER so it can name the agency behind an agency task (the caree's phone can't read
-- agency staff membership); it checks access itself and only ever returns this circle's tasks.
-- ---------------------------------------------------------------------------
create function public.day_tasks(p_circle_id uuid, p_day date default null)
returns table (
  task_id uuid,
  title text,
  due_at timestamptz,          -- this day's occurrence time, or null for "anytime"
  source public.task_source,
  source_name text,            -- who added it ("Sarah") or which agency ("Brightside"), for the label
  ask_to_tick boolean,
  repeats boolean,
  done boolean,
  done_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_tz text;
  v_today date;
  v_day date;
  v_family_or_device boolean;
begin
  select c.timezone into v_tz from public.circle c where c.id = p_circle_id;
  v_today := private.circle_today(p_circle_id);
  v_day := coalesce(p_day, v_today);
  v_family_or_device := private.is_family(p_circle_id) or private.is_caree_device(p_circle_id);

  if v_tz is null or not (v_family_or_device or private.is_assigned_agency_staff(p_circle_id)) then
    raise exception 'not allowed to see this circle' using errcode = '42501';
  end if;
  -- Agency staff see today only (matches their task RLS).
  if not v_family_or_device and v_day <> v_today then
    raise exception 'agency staff can only see today' using errcode = '42501';
  end if;

  return query
  select
    t.id,
    t.title,
    case when t.due_at is null then null
         when t.repeat_rule is null then t.due_at
         else (v_day + (t.due_at at time zone v_tz)::time) at time zone v_tz
    end as occurrence,
    t.source,
    case t.source
      when 'carer' then coalesce(
        (select cm.display_label from public.circle_member cm
          where cm.circle_id = p_circle_id and cm.person_id = t.created_by limit 1),
        (select p.display_name from public.person p where p.id = t.created_by))
      when 'agency' then
        (select w.name from public.workspace_member wm
           join public.circle_member cm on cm.organisation_id = wm.workspace_id
                                       and cm.circle_id = p_circle_id and cm.role = 'agency'
           join public.workspace w on w.id = wm.workspace_id
          where wm.person_id = t.created_by limit 1)
      else null
    end,
    t.ask_to_tick,
    t.repeat_rule is not null,
    (tc.task_id is not null) or (t.repeat_rule is null and t.done_at is not null),
    coalesce(tc.done_at, case when t.repeat_rule is null then t.done_at end)
  from public.task t
  left join public.task_completion tc on tc.task_id = t.id and tc.day = v_day
  where t.circle_id = p_circle_id
    and private.task_occurs_on(t.repeat_rule, t.due_at, t.created_at, t.done_at, v_day, v_tz)
    and (v_family_or_device
         or private.agency_can_see_task(t.circle_id, t.due_at, t.source, t.created_by)
         or t.repeat_rule is not null)   -- agency: today's repeating tasks count as today's
  order by occurrence nulls last, t.title;
end;
$$;

-- ---------------------------------------------------------------------------
-- tick_task(task, done, day) — tick (or untick) a task for a day.
-- The caree's phone or family may tick. p_day lets an offline tick replay onto the day it happened
-- (today or up to 7 days back). Idempotent: ticking twice is fine.
-- ---------------------------------------------------------------------------
create function public.tick_task(p_task_id uuid, p_done boolean default true, p_day date default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_task public.task;
  v_tz text;
  v_today date;
  v_day date;
  v_device uuid;
  v_person uuid := private.current_person_id();
begin
  select * into v_task from public.task where id = p_task_id;
  if v_task.id is null then
    raise exception 'task not found' using errcode = '42501';   -- same error as "not allowed"
  end if;
  if not (private.is_caree_device(v_task.circle_id) or private.is_family(v_task.circle_id)) then
    raise exception 'task not found' using errcode = '42501';
  end if;

  select c.timezone into v_tz from public.circle c where c.id = v_task.circle_id;
  v_today := private.circle_today(v_task.circle_id);
  v_day := coalesce(p_day, v_today);
  if v_day > v_today or v_day < v_today - 7 then
    raise exception 'can only tick today or the last 7 days' using errcode = '22023';
  end if;
  if not private.task_occurs_on(v_task.repeat_rule, v_task.due_at, v_task.created_at,
                                case when p_done then null else v_task.done_at end, v_day, v_tz) then
    raise exception 'that task is not on that day' using errcode = '22023';
  end if;

  if private.is_caree_device(v_task.circle_id) then
    v_device := nullif((select auth.jwt()) -> 'app_metadata' ->> 'caree_device_id', '')::uuid;
  end if;

  if p_done then
    insert into public.task_completion (task_id, day, circle_id, done_by_device, done_by_person)
    values (v_task.id, v_day, v_task.circle_id, v_device, v_person)
    on conflict (task_id, day) do nothing;
    if v_task.repeat_rule is null then
      update public.task set done_at = coalesce(done_at, now()) where id = v_task.id;
    end if;
  else
    delete from public.task_completion where task_id = v_task.id and day = v_day;
    if v_task.repeat_rule is null then
      update public.task set done_at = null where id = v_task.id;
    end if;
  end if;

  insert into public.audit_event (circle_id, actor_id, action, object_type, object_id, reason)
  values (v_task.circle_id, v_person, case when p_done then 'tick_task' else 'untick_task' end,
          'task', v_task.id,
          'day ' || v_day || case when v_device is not null then ' (caree phone)' else '' end);
end;
$$;

revoke all on function public.day_tasks(uuid, date) from public, anon;
revoke all on function public.tick_task(uuid, boolean, date) from public, anon;
grant execute on function public.day_tasks(uuid, date) to authenticated;
grant execute on function public.tick_task(uuid, boolean, date) to authenticated;
revoke all on function private.circle_today(uuid) from public, anon;
revoke all on function private.task_occurs_on(text, timestamptz, timestamptz, timestamptz, date, text) from public, anon;
grant execute on function private.circle_today(uuid) to authenticated;
grant execute on function private.task_occurs_on(text, timestamptz, timestamptz, timestamptz, date, text) to authenticated;
