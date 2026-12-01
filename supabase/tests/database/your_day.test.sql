-- N-007: day_tasks + tick_task + task_completion
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Circle A: Margaret (caree), Sarah (family_owner), Brightside (active agency, Alice assigned), one paired phone.
-- Circle B: Peter, Fiona.
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-0000000000a2', 'sarah@example.test'),
  ('a0000000-0000-0000-0000-0000000000a4', 'alice@example.test'),
  ('a0000000-0000-0000-0000-0000000000a9', 'fiona@example.test');
insert into public.person (id, auth_user_id, display_name) values
  ('10000000-0000-0000-0000-000000000001', null, 'Margaret'),
  ('10000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-0000000000a2', 'Sarah Jones'),
  ('10000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-0000000000a4', 'Alice'),
  ('10000000-0000-0000-0000-000000000008', null, 'Peter'),
  ('10000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-0000000000a9', 'Fiona');
insert into public.workspace (id, type, name) values
  ('20000000-0000-0000-0000-000000000001', 'personal', 'Family A'),
  ('20000000-0000-0000-0000-000000000002', 'organisation', 'Brightside'),
  ('20000000-0000-0000-0000-000000000004', 'personal', 'Family B');
insert into public.workspace_member (workspace_id, person_id, role) values
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000004', 'care_worker');
insert into public.circle (id, caree_id, owner_workspace_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000004');
insert into public.circle_member (circle_id, person_id, organisation_id, role, display_label) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', null, 'caree', 'Mum'),
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', null, 'family_owner', 'Sarah'),
  ('30000000-0000-0000-0000-000000000001', null, '20000000-0000-0000-0000-000000000002', 'agency', 'Brightside'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', null, 'caree', 'Dad'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000009', null, 'family_owner', 'Fiona');
insert into public.agency_assignment (circle_id, person_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004');
insert into public.caree_device (id, circle_id, token_hash) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'hash-a');

-- Dates relative to "today" in London, at fixed local times.
create temp table t_d as
select (now() at time zone 'Europe/London')::date as today;
create function pg_temp.at_local(d date, t time) returns timestamptz
  language sql immutable as $$ select (d + t) at time zone 'Europe/London' $$;

-- Weekday code for today and another day, e.g. 'MO'.
create temp table t_wd as
select upper(substr(to_char(today, 'Dy'), 1, 2)) as today_code,
       upper(substr(to_char(today + 1, 'Dy'), 1, 2)) as tomorrow_code
from t_d;

insert into public.task (id, circle_id, title, due_at, repeat_rule, source, created_by, created_at)
select * from (values
  -- daily tablets at 09:00, started a week ago
  ('50000000-0000-0000-0000-000000000001'::uuid, '30000000-0000-0000-0000-000000000001'::uuid, 'Morning tablets',
   pg_temp.at_local((select today from t_d) - 7, '09:00'), 'FREQ=DAILY', 'routine'::public.task_source,
   null::uuid, now() - interval '8 days'),
  -- weekly on today's weekday at 18:00
  ('50000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'Bins out',
   pg_temp.at_local((select today from t_d) - 14, '18:00'), 'FREQ=WEEKLY;BYDAY=' || (select today_code from t_wd),
   'carer', '10000000-0000-0000-0000-000000000002', now() - interval '15 days'),
  -- weekly on tomorrow's weekday only: not today
  ('50000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001', 'Library van',
   pg_temp.at_local((select today from t_d) - 14, '10:00'), 'FREQ=WEEKLY;BYDAY=' || (select tomorrow_code from t_wd),
   'routine', null, now() - interval '15 days'),
  -- one-off today 14:30, added by the agency
  ('50000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000001', 'Care visit',
   pg_temp.at_local((select today from t_d), '14:30'), null, 'agency',
   '10000000-0000-0000-0000-000000000004', now() - interval '1 day'),
  -- one-off tomorrow: not today
  ('50000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000001', 'GP appointment',
   pg_temp.at_local((select today from t_d) + 1, '11:00'), null, 'carer',
   '10000000-0000-0000-0000-000000000002', now() - interval '1 day'),
  -- anytime, no date
  ('50000000-0000-0000-0000-000000000006', '30000000-0000-0000-0000-000000000001', 'Ring the plumber',
   null, null, 'caree', null, now() - interval '2 days'),
  -- circle B
  ('50000000-0000-0000-0000-000000000009', '30000000-0000-0000-0000-000000000002', 'Peter''s tablets',
   pg_temp.at_local((select today from t_d) - 3, '08:00'), 'FREQ=DAILY', 'routine', null, now() - interval '4 days')
) v;

create temp table t_ids (k text, id uuid);
grant select on t_ids, t_d, t_wd to authenticated;

-- ---------------------------------------------------------------------------
-- The caree's phone: today's list
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true,"app_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000001"}}', true);
set local role authenticated;

select is(
  array(select title from public.day_tasks('30000000-0000-0000-0000-000000000001')),
  array['Morning tablets', 'Care visit', 'Bins out', 'Ring the plumber'],
  'today: daily, today''s one-off, today''s weekly, then anytime last — tomorrow''s items excluded');
select is(
  (select to_char(due_at at time zone 'Europe/London', 'HH24:MI') from public.day_tasks('30000000-0000-0000-0000-000000000001') where title = 'Morning tablets'),
  '09:00', 'a repeating task shows today''s occurrence at its usual time');
select ok(
  (select (due_at at time zone 'Europe/London')::date = (select today from t_d) from public.day_tasks('30000000-0000-0000-0000-000000000001') where title = 'Morning tablets'),
  'the occurrence is dated today, not the start date');
select is((select source_name from public.day_tasks('30000000-0000-0000-0000-000000000001') where title = 'Bins out'),
  'Sarah', 'a carer task is labelled with what Mum calls them');
select is((select source_name from public.day_tasks('30000000-0000-0000-0000-000000000001') where title = 'Care visit'),
  'Brightside', 'an agency task is labelled with the agency''s name');
select is(
  array(select title from public.day_tasks('30000000-0000-0000-0000-000000000001', (select today from t_d) + 1)),
  array['Morning tablets', 'Library van', 'GP appointment', 'Ring the plumber'],
  'tomorrow: by time (09:00 daily, 10:00 weekly, 11:00 GP), then anytime');
select throws_ok($$ select * from public.day_tasks('30000000-0000-0000-0000-000000000002') $$,
  '42501', null, 'the phone cannot read another circle''s day');

-- Ticking
select lives_ok($$ select public.tick_task('50000000-0000-0000-0000-000000000001') $$, 'the phone ticks the tablets');
select lives_ok($$ select public.tick_task('50000000-0000-0000-0000-000000000001') $$, 'ticking twice is harmless');
select is((select done from public.day_tasks('30000000-0000-0000-0000-000000000001') where title = 'Morning tablets'),
  true, 'tablets are done today');
select is((select done from public.day_tasks('30000000-0000-0000-0000-000000000001', (select today from t_d) + 1) where title = 'Morning tablets'),
  false, '…but not done tomorrow (repeating tasks reset each day)');
select is((select count(*)::int from public.task_completion), 1, 'the phone can read its circle''s completions');

-- Offline replay onto yesterday, and limits
select lives_ok(format('select public.tick_task(%L, true, %L)', '50000000-0000-0000-0000-000000000001', (select today from t_d) - 1),
  'an offline tick replays onto yesterday');
select throws_ok(format('select public.tick_task(%L, true, %L)', '50000000-0000-0000-0000-000000000001', (select today from t_d) + 1),
  '22023', null, 'cannot tick a future day');
select throws_ok(format('select public.tick_task(%L, true, %L)', '50000000-0000-0000-0000-000000000001', (select today from t_d) - 8),
  '22023', null, 'cannot tick more than 7 days back');
select throws_ok($$ select public.tick_task('50000000-0000-0000-0000-000000000005') $$,
  '22023', null, 'cannot tick a task that isn''t on today');

-- One-off and anytime
select lives_ok($$ select public.tick_task('50000000-0000-0000-0000-000000000006') $$, 'tick the anytime task');
select is((select done from public.day_tasks('30000000-0000-0000-0000-000000000001') where title = 'Ring the plumber'),
  true, 'the anytime task is done today');
select is(
  (select count(*)::int from public.day_tasks('30000000-0000-0000-0000-000000000001', (select today from t_d) + 1) where title = 'Ring the plumber'),
  0, 'a done anytime task no longer appears on later days');

-- Untick
select lives_ok($$ select public.tick_task('50000000-0000-0000-0000-000000000001', false) $$, 'untick the tablets');
select is((select done from public.day_tasks('30000000-0000-0000-0000-000000000001') where title = 'Morning tablets'),
  false, 'tablets are not done after unticking');

-- No direct writes
select throws_ok($$ insert into public.task_completion (task_id, day, circle_id) values
  ('50000000-0000-0000-0000-000000000002', current_date, '30000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'the phone cannot write task_completion directly');
select throws_ok($$ select public.tick_task('50000000-0000-0000-0000-000000000009') $$,
  '42501', null, 'the phone cannot tick another circle''s task');
reset role;

-- ---------------------------------------------------------------------------
-- Family, agency, others
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select lives_ok($$ select public.tick_task('50000000-0000-0000-0000-000000000002') $$, 'family can tick for Mum');
select is((select count(*)::int from public.task_completion), 3, 'family sees the circle''s completions (yesterday tablets, plumber, bins)');
select is((select done_by_person is not null and done_by_device is null from public.task_completion
           where task_id = '50000000-0000-0000-0000-000000000002'), true, 'a family tick records the person');
reset role;

select is((select done_by_device from public.task_completion where task_id = '50000000-0000-0000-0000-000000000006'),
  '40000000-0000-0000-0000-000000000001'::uuid, 'a phone tick records the device');
select is((select count(*)::int from public.audit_event where action in ('tick_task', 'untick_task')), 6,
  'every tick and untick is audited (including the repeated tick)');

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a4"}', true);
set local role authenticated;
select throws_ok($$ select public.tick_task('50000000-0000-0000-0000-000000000004') $$,
  '42501', null, 'agency staff cannot tick (yet)');
select is((select count(*)::int from public.day_tasks('30000000-0000-0000-0000-000000000001')), 3,
  'assigned agency staff see today''s timed and repeating tasks, not the caree''s anytime note');
select throws_ok(format('select * from public.day_tasks(%L, %L)', '30000000-0000-0000-0000-000000000001', (select today from t_d) + 1),
  '42501', null, 'agency staff cannot see other days');
reset role;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a9"}', true);
set local role authenticated;
select throws_ok($$ select * from public.day_tasks('30000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'family of another circle cannot read this day');
select is((select count(*)::int from public.task_completion), 0, 'family of another circle sees no completions');
reset role;

set local role anon;
select throws_ok($$ select * from public.day_tasks('30000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'anon cannot call day_tasks');
reset role;

select * from finish();
rollback;
