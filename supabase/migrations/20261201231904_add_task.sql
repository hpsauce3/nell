-- N-008: carers add tasks to the caree's day; changes reach phones live.
--
-- add_task(circle, title, due_at?, repeat_rule?, ask_to_tick?, notify_if_missed?, spoken_reminder?) → task id
--   * family add as source 'carer'; assigned agency staff as source 'agency'
--   * repeat_rule: none, FREQ=DAILY, or FREQ=WEEKLY[;BYDAY=MO,TU,…] (what day_tasks understands)
--   * writes an audit_event
-- Realtime: task and task_completion join the supabase_realtime publication. Supabase Realtime applies
-- each subscriber's RLS, so a phone only hears about its own circle.

create function public.add_task(
  p_circle_id uuid,
  p_title text,
  p_due_at timestamptz default null,
  p_repeat_rule text default null,
  p_ask_to_tick boolean default true,
  p_notify_if_missed boolean default true,
  p_spoken_reminder text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text := nullif(btrim(p_title), '');
  v_rule text := nullif(upper(btrim(p_repeat_rule)), '');
  v_spoken text := nullif(btrim(p_spoken_reminder), '');
  v_person uuid := private.current_person_id();
  v_source public.task_source;
  v_task_id uuid;
begin
  if private.current_device_circle_id() is not null or v_person is null then
    raise exception 'only carers can add tasks here' using errcode = '42501';
  end if;
  if private.is_family(p_circle_id) then
    v_source := 'carer';
  elsif private.is_assigned_agency_staff(p_circle_id) then
    v_source := 'agency';
  else
    raise exception 'not allowed to add to this circle' using errcode = '42501';
  end if;

  if v_title is null or length(v_title) > 120 then
    raise exception 'a title of 1 to 120 characters is required' using errcode = '22023';
  end if;
  if v_spoken is not null and length(v_spoken) > 300 then
    raise exception 'the spoken reminder must be 300 characters or fewer' using errcode = '22023';
  end if;
  if v_rule is not null
     and v_rule !~ '^FREQ=DAILY$'
     and v_rule !~ '^FREQ=WEEKLY(;BYDAY=(MO|TU|WE|TH|FR|SA|SU)(,(MO|TU|WE|TH|FR|SA|SU))*)?$' then
    raise exception 'unsupported repeat rule' using errcode = '22023';
  end if;

  insert into public.task (circle_id, title, due_at, repeat_rule, source, created_by,
                           ask_to_tick, notify_if_missed, spoken_reminder)
  values (p_circle_id, v_title, p_due_at, v_rule, v_source, v_person,
          coalesce(p_ask_to_tick, true), coalesce(p_notify_if_missed, true), v_spoken)
  returning id into v_task_id;

  insert into public.audit_event (circle_id, actor_id, action, object_type, object_id)
  values (p_circle_id, v_person, 'add_task', 'task', v_task_id);

  return v_task_id;
end;
$$;

revoke all on function public.add_task(uuid, text, timestamptz, text, boolean, boolean, text) from public, anon;
grant execute on function public.add_task(uuid, text, timestamptz, text, boolean, boolean, text) to authenticated;

-- Live updates for the caree's day and the carer's "Her day".
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.task, public.task_completion;
  end if;
end
$$;
