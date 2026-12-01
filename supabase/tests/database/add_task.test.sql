-- N-008: add_task
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-0000000000a2', 'sarah@example.test'),
  ('a0000000-0000-0000-0000-0000000000a4', 'alice@example.test'),
  ('a0000000-0000-0000-0000-0000000000a9', 'fiona@example.test');
insert into public.person (id, auth_user_id, display_name) values
  ('10000000-0000-0000-0000-000000000001', null, 'Margaret'),
  ('10000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-0000000000a2', 'Sarah'),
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
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000009', null, 'family_owner', 'Fiona');
insert into public.agency_assignment (circle_id, person_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004');
insert into public.caree_device (id, circle_id, token_hash) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'hash-a');

-- Family adds a weekly bins reminder.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select lives_ok($$ select public.add_task('30000000-0000-0000-0000-000000000001', '  Put the bins out ',
  now() + interval '1 hour', 'freq=weekly;byday=tu', true, true, 'Margaret, it''s bin night.') $$,
  'family can add a weekly task');
select is((select source::text from public.task where title = 'Put the bins out'), 'carer', 'family tasks are source carer');
select is((select repeat_rule from public.task where title = 'Put the bins out'), 'FREQ=WEEKLY;BYDAY=TU', 'title trimmed, rule normalised to upper case');
select is((select spoken_reminder from public.task where title = 'Put the bins out'), 'Margaret, it''s bin night.', 'the spoken reminder is stored');
select is((select created_by from public.task where title = 'Put the bins out'), '10000000-0000-0000-0000-000000000002'::uuid, 'created_by is the carer');
select lives_ok($$ select public.add_task('30000000-0000-0000-0000-000000000001', 'Ring the plumber') $$,
  'an anytime task needs only a title');
select throws_ok($$ select public.add_task('30000000-0000-0000-0000-000000000001', '   ') $$, '22023', null, 'a blank title is refused');
select throws_ok($$ select public.add_task('30000000-0000-0000-0000-000000000001', 'X', now(), 'FREQ=HOURLY') $$,
  '22023', null, 'an unsupported repeat rule is refused');
select throws_ok($$ select public.add_task('30000000-0000-0000-0000-000000000001', 'X', now(), 'FREQ=WEEKLY;BYDAY=XX') $$,
  '22023', null, 'a bad weekday is refused');
select throws_ok(format('select public.add_task(%L, %L)', '30000000-0000-0000-0000-000000000001', repeat('a', 121)),
  '22023', null, 'a title over 120 characters is refused');
select throws_ok($$ select public.add_task('30000000-0000-0000-0000-000000000002', 'X') $$,
  '42501', null, 'family cannot add to another circle');
reset role;

select is((select count(*)::int from public.audit_event where action = 'add_task'), 2, 'each added task is audited');

-- The caree's phone sees the new task on its day.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true,"app_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000001"}}', true);
set local role authenticated;
select ok((select count(*) from public.day_tasks('30000000-0000-0000-0000-000000000001') where title = 'Ring the plumber') = 1,
  'the new task appears on the caree''s day');
select throws_ok($$ select public.add_task('30000000-0000-0000-0000-000000000001', 'X') $$,
  '42501', null, 'the caree''s phone cannot use add_task (Nell will add caree tasks later)');
reset role;

-- Assigned agency staff add as the agency.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a4"}', true);
set local role authenticated;
select lives_ok($$ select public.add_task('30000000-0000-0000-0000-000000000001', 'Care visit', now() + interval '2 hours') $$,
  'assigned agency staff can add a task');
reset role;
select is((select source::text from public.task where title = 'Care visit'), 'agency', 'agency tasks are source agency');

-- Others
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a9"}', true);
set local role authenticated;
select throws_ok($$ select public.add_task('30000000-0000-0000-0000-000000000001', 'X') $$,
  '42501', null, 'family of another circle cannot add');
reset role;
set local role anon;
select throws_ok($$ select public.add_task('30000000-0000-0000-0000-000000000001', 'X') $$,
  '42501', null, 'anon cannot add');
reset role;

-- Realtime publication includes the day's tables (where the publication exists).
select ok(
  not exists (select 1 from pg_publication where pubname = 'supabase_realtime')
  or (select count(*) from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename in ('task', 'task_completion')) = 2,
  'task and task_completion are published for realtime');

select * from finish();
rollback;
