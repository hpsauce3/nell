-- N-013: every write function is audited, the phone's actions are hers, and only the family owner
-- can list who did what.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------------------------------------------------------------------------
-- Guard: the public write functions. Adding one means adding it here AND auditing it (below).
-- ---------------------------------------------------------------------------
select is(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.provolatile = 'v'
      and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')),
  array['add_task', 'claim_escalation', 'create_circle_for_caree', 'issue_pairing_link',
        'redeem_pairing_link', 'resolve_escalation', 'submit_check_in', 'tick_task'],
  'the public write functions are exactly the audited ones below (add a new one here with a test)');

-- ---------------------------------------------------------------------------
-- Fixtures: Sarah makes a circle for Mum; Tom joins as family; Fiona has her own circle elsewhere.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, is_anonymous) values
  ('a0000000-0000-0000-0000-0000000000a2', 'sarah@example.test', false),
  ('a0000000-0000-0000-0000-0000000000a3', 'tom@example.test', false),
  ('a0000000-0000-0000-0000-0000000000a9', 'fiona@example.test', false),
  ('d0000000-0000-0000-0000-0000000000d1', null, true);
insert into public.person (id, auth_user_id, display_name) values
  ('10000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-0000000000a3', 'Tom'),
  ('10000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-0000000000a9', 'Fiona');

create temp table t (k text primary key, v text);
grant all on t to authenticated, anon;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
insert into t select 'circle', public.create_circle_for_caree('Sarah', 'Margaret', 'Mum')::text;
insert into t select 'code', code from public.issue_pairing_link((select v::uuid from t where k = 'circle'));
insert into t select 'task', public.add_task((select v::uuid from t where k = 'circle'), 'Put the bins out')::text;
reset role;

insert into public.circle_member (circle_id, person_id, role, display_label)
select v::uuid, '10000000-0000-0000-0000-000000000003', 'family', 'Tom' from t where k = 'circle';

-- Mum's phone pairs, ticks the bins and checks in (not so good, and says yes to sharing).
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true}', true);
set local role authenticated;
select lives_ok(format('select public.redeem_pairing_link(%L)', (select v from t where k = 'code')), 'her phone pairs');
reset role;
insert into t select 'device', id::text from public.caree_device;

select set_config('request.jwt.claims', format(
  '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true,"app_metadata":{"caree_device_id":"%s"}}',
  (select v from t where k = 'device')), true);
set local role authenticated;
select lives_ok(format('select public.tick_task(%L)', (select v from t where k = 'task')), 'her phone ticks the bins');
select lives_ok($$ select public.submit_check_in('low', true, 'Margaret isn''t feeling so good this morning.') $$,
  'her phone checks in');
reset role;

-- The timer (no session at all) steps an escalation; Tom claims it; Sarah resolves it.
select set_config('request.jwt.claims', '', true);
insert into public.escalation (circle_id, kind, state, day)
select v::uuid, 'missed_checkin', 'circle_alerted', (now() at time zone 'Europe/London')::date - 1 from t where k = 'circle';
insert into t select 'esc', id::text from public.escalation;
insert into public.audit_event (circle_id, action, object_type, object_id)
select (select v::uuid from t where k = 'circle'), 'escalation_circle_alerted', 'escalation', (select v::uuid from t where k = 'esc');

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a3"}', true);
set local role authenticated;
select lives_ok(format('select public.claim_escalation(%L)', (select v from t where k = 'esc')), 'Tom claims');
reset role;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select lives_ok(format('select public.resolve_escalation(%L, %L)', (select v from t where k = 'esc'), 'Spoke to her, all fine'),
  'Sarah resolves');
reset role;

-- ---------------------------------------------------------------------------
-- Every write function left an audit event, with the right actor
-- ---------------------------------------------------------------------------
create temp table t_who as
select a.action, a.actor_id, p.display_name
  from public.audit_event a left join public.person p on p.id = a.actor_id
 where a.circle_id = (select v::uuid from t where k = 'circle');

select is((select display_name from t_who where action = 'create_circle'), 'Sarah', 'create_circle_for_caree: by Sarah');
select is((select display_name from t_who where action = 'issue_pairing_link'), 'Sarah', 'issue_pairing_link: by Sarah');
select is((select display_name from t_who where action = 'add_task'), 'Sarah', 'add_task: by Sarah');
select is((select display_name from t_who where action = 'pair_device'), 'Margaret', 'redeem_pairing_link: by Mum (her phone)');
select is((select display_name from t_who where action = 'tick_task'), 'Margaret', 'tick_task on her phone: by Mum');
select is((select display_name from t_who where action = 'check_in'), 'Margaret', 'submit_check_in: by Mum');
select is((select display_name from t_who where action = 'raise_item'), 'Margaret', 'sharing at check-in: by Mum');
select is((select display_name from t_who where action = 'escalation_claimed'), 'Tom', 'claim_escalation: by Tom');
select is((select display_name from t_who where action = 'escalation_resolved'), 'Sarah', 'resolve_escalation: by Sarah');
select is((select actor_id from t_who where action = 'escalation_circle_alerted'), null, 'the timer has no actor (Nell)');

-- ---------------------------------------------------------------------------
-- circle_activity: the owner's list
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select is((select count(*)::int from public.circle_activity((select v::uuid from t where k = 'circle'))), 10,
  'Sarah (owner) sees all ten things that happened');
select is((select action from public.circle_activity((select v::uuid from t where k = 'circle')) limit 1),
  'escalation_resolved', 'newest first');
select is((select actor_label from public.circle_activity((select v::uuid from t where k = 'circle'))
            where action = 'tick_task'), 'Mum', 'her actions are labelled as the family calls her');
select is((select object_label from public.circle_activity((select v::uuid from t where k = 'circle'))
            where action = 'tick_task'), 'Put the bins out', 'task actions carry the task''s title');
select ok((select by_caree from public.circle_activity((select v::uuid from t where k = 'circle'))
            where action = 'check_in'), 'her check-in is marked as hers');
select ok((select by_me and actor_label = 'Sarah' from public.circle_activity((select v::uuid from t where k = 'circle'))
            where action = 'add_task'), 'Sarah''s own actions are marked as hers');
select is((select actor_label from public.circle_activity((select v::uuid from t where k = 'circle'))
            where action = 'escalation_claimed'), 'Tom', 'Tom is named');
select is((select actor_label from public.circle_activity((select v::uuid from t where k = 'circle'))
            where action = 'escalation_circle_alerted'), null, 'timer steps have no person (shown as Nell)');
select is((select count(*)::int from public.circle_activity((select v::uuid from t where k = 'circle'), null, 3)), 3,
  'a page size is honoured');
select is((select count(*)::int from public.circle_activity((select v::uuid from t where k = 'circle'), now())), 0,
  'paging: nothing before the oldest time');
reset role;

select ok(
  not exists (select 1 from pg_proc p, unnest(p.proargnames) n
               where p.proname = 'circle_activity' and n in ('reason', 'mood', 'outcome')),
  'the free-text reason (mood, outcomes) is never returned');

-- Others get nothing.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a3"}', true);
set local role authenticated;
select is((select count(*)::int from public.circle_activity((select v::uuid from t where k = 'circle'))), 0,
  'Tom (family, not the owner) sees no activity');
reset role;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a9"}', true);
set local role authenticated;
select is((select count(*)::int from public.circle_activity((select v::uuid from t where k = 'circle'))), 0,
  'another family sees no activity');
reset role;

select set_config('request.jwt.claims', format(
  '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true,"app_metadata":{"caree_device_id":"%s"}}',
  (select v from t where k = 'device')), true);
set local role authenticated;
select is((select count(*)::int from public.circle_activity((select v::uuid from t where k = 'circle'))), 0,
  'her phone sees no activity');
reset role;

set local role anon;
select throws_ok(format('select * from public.circle_activity(%L)', (select v from t where k = 'circle')),
  '42501', null, 'anon cannot call circle_activity');
reset role;

select * from finish();
rollback;
