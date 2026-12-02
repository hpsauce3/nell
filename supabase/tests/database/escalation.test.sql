-- N-010: missed check-in escalation (simulated clock), claim, late check-in, resolve, notifications
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-0000000000a2', 'sarah@example.test'),
  ('a0000000-0000-0000-0000-0000000000a3', 'tom@example.test'),
  ('a0000000-0000-0000-0000-0000000000a9', 'fiona@example.test'),
  ('a0000000-0000-0000-0000-0000000000ae', 'erin@example.test');
insert into public.person (id, auth_user_id, display_name) values
  ('10000000-0000-0000-0000-000000000001', null, 'Margaret'),
  ('10000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-0000000000a2', 'Sarah'),
  ('10000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-0000000000a3', 'Tom'),
  ('10000000-0000-0000-0000-000000000008', null, 'Peter'),
  ('10000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-0000000000a9', 'Fiona'),
  ('10000000-0000-0000-0000-00000000000c', null, 'Clive'),
  ('10000000-0000-0000-0000-00000000000d', null, 'Edna'),
  ('10000000-0000-0000-0000-00000000000e', 'a0000000-0000-0000-0000-0000000000ae', 'Erin');
insert into public.workspace (id, type, name) values
  ('20000000-0000-0000-0000-000000000001', 'personal', 'Family A'),
  ('20000000-0000-0000-0000-000000000004', 'personal', 'Family B'),
  ('20000000-0000-0000-0000-00000000000e', 'personal', 'Family E');
-- A: Margaret, paired phone, no check-in. B: Peter, paired, checked in. C: Clive, no phone. E: Edna, paired.
insert into public.circle (id, caree_id, owner_workspace_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000004'),
  ('30000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000c', '20000000-0000-0000-0000-000000000004'),
  ('30000000-0000-0000-0000-00000000000e', '10000000-0000-0000-0000-00000000000d', '20000000-0000-0000-0000-00000000000e');
insert into public.circle_member (circle_id, person_id, role, display_label) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'caree', 'Mum'),
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'family_owner', 'Sarah'),
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'family', 'Tom'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', 'caree', 'Dad'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000009', 'family_owner', 'Fiona'),
  ('30000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000c', 'caree', 'Clive'),
  ('30000000-0000-0000-0000-00000000000e', '10000000-0000-0000-0000-00000000000d', 'caree', 'Gran'),
  ('30000000-0000-0000-0000-00000000000e', '10000000-0000-0000-0000-00000000000e', 'family_owner', 'Erin');
insert into public.caree_device (id, circle_id, token_hash) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'hash-a'),
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', 'hash-b'),
  ('40000000-0000-0000-0000-00000000000e', '30000000-0000-0000-0000-00000000000e', 'hash-e');
insert into public.check_in (circle_id, day, mood, method) values
  ('30000000-0000-0000-0000-000000000002', (now() at time zone 'Europe/London')::date, 'good', 'tap');

-- Simulated clock: today (London) at a given local time.
create function pg_temp.at(t time) returns timestamptz language sql stable as
  $$ select (((now() at time zone 'Europe/London')::date) + t) at time zone 'Europe/London' $$;
create function pg_temp.esc(c uuid) returns public.escalation language sql stable as
  $$ select * from public.escalation where circle_id = c and kind = 'missed_checkin' $$;

-- ---------------------------------------------------------------------------
-- Walking the states
-- ---------------------------------------------------------------------------
select is(private.advance_escalations(pg_temp.at('09:00')), 0, '09:00: before the check-in time, nothing happens');
select is((select count(*)::int from public.escalation), 0, 'no escalations yet');

select ok(private.advance_escalations(pg_temp.at('09:16')) >= 2, '09:16: escalations open');
select is((pg_temp.esc('30000000-0000-0000-0000-000000000001')).state::text, 'waiting', 'A (no check-in, phone paired) is waiting');
select is((pg_temp.esc('30000000-0000-0000-0000-000000000001')).next_step_at, pg_temp.at('09:30'), 'A''s next step is at 09:30');
select is((select count(*)::int from public.escalation where circle_id = '30000000-0000-0000-0000-000000000002'), 0,
  'B checked in, so no escalation');
select is((select count(*)::int from public.escalation where circle_id = '30000000-0000-0000-0000-00000000000c'), 0,
  'C has no paired phone, so no escalation (she can''t check in)');
select is(private.advance_escalations(pg_temp.at('09:16')), 0, 'running again at the same time changes nothing');

-- Escalation ids, readable by the test users (who can't use pg_temp helpers, and may not see the rows).
create temp table t_esc as select circle_id, id from public.escalation;
grant select on t_esc to authenticated, anon;

select ok(private.advance_escalations(pg_temp.at('09:31')) >= 1, '09:31: a step');
select is((pg_temp.esc('30000000-0000-0000-0000-000000000001')).state::text, 'nudged', 'A is nudged');
select is((select count(*)::int from public.notification
           where recipient_device_id = '40000000-0000-0000-0000-000000000001' and kind = 'checkin_nudge'), 1,
  'the nudge goes to her phone');

select ok(private.advance_escalations(pg_temp.at('09:46')) >= 1, '09:46: a step');
select is((pg_temp.esc('30000000-0000-0000-0000-000000000001')).state::text, 'called', 'A is at the call step');
select ok(exists (select 1 from public.audit_event where action = 'escalation_called' and reason like '%no telephony yet%'),
  'the call step is recorded as skipped until telephony exists');

select ok(private.advance_escalations(pg_temp.at('10:01')) >= 1, '10:01: a step');
select is((pg_temp.esc('30000000-0000-0000-0000-000000000001')).state::text, 'circle_alerted', 'A''s family is alerted');
select is((pg_temp.esc('30000000-0000-0000-0000-000000000001')).next_step_at, null, 'no further timed steps');
select is((select count(*)::int from public.notification
           where escalation_id = (select id from t_esc where circle_id = '30000000-0000-0000-0000-000000000001') and kind = 'missed_checkin_alert'), 2,
  'Sarah and Tom are both alerted');
select is((select params ->> 'caree_label' from public.notification where kind = 'missed_checkin_alert' limit 1), 'Mum',
  'the alert says who, as the family calls her (text comes from @nell/copy, not the database)');
select is(private.advance_escalations(pg_temp.at('10:30')), 0, 'nothing more happens on its own');

-- ---------------------------------------------------------------------------
-- Who sees what
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select is((select count(*)::int from public.notification), 1, 'Sarah sees only her own notification');
select is((select escalation_state::text from public.checkin_status('30000000-0000-0000-0000-000000000001')), 'circle_alerted',
  'Sarah''s status card sees the escalation');
reset role;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true,"app_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000001"}}', true);
set local role authenticated;
select is((select count(*)::int from public.notification), 1, 'her phone sees its nudge');
select is((select kind from public.notification), 'checkin_nudge', '…and only the nudge');
reset role;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a9"}', true);
set local role authenticated;
select is((select count(*)::int from public.notification), 0, 'another family sees no notifications');
select throws_ok(format('select public.claim_escalation(%L)', (select id from t_esc where circle_id = '30000000-0000-0000-0000-000000000001')),
  '42501', null, 'another family cannot claim');
reset role;

-- ---------------------------------------------------------------------------
-- Claiming: "I'll call her now"
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a3"}', true);
set local role authenticated;
select lives_ok(format('select public.claim_escalation(%L)', (select id from t_esc where circle_id = '30000000-0000-0000-0000-000000000001')),
  'Tom claims it');
select is((select claimed_by_me from public.checkin_status('30000000-0000-0000-0000-000000000001')), true,
  'Tom''s status card knows he claimed it');
reset role;

select is((pg_temp.esc('30000000-0000-0000-0000-000000000001')).state::text, 'claimed', 'the escalation is claimed');
select is((select count(*)::int from public.notification where kind = 'escalation_claimed'), 1,
  'one notification about the claim: to Sarah, not to Tom');
select is((select params ->> 'claimer_label' from public.notification where kind = 'escalation_claimed'), 'Tom',
  'it says who is calling');

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select throws_ok(format('select public.claim_escalation(%L)', (select id from t_esc where circle_id = '30000000-0000-0000-0000-000000000001')),
  '22023', null, 'Sarah cannot claim it as well');
select is((select claimed_by_label from public.checkin_status('30000000-0000-0000-0000-000000000001')), 'Tom',
  'Sarah sees that Tom is calling');
reset role;

-- ---------------------------------------------------------------------------
-- A late check-in resolves it
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true,"app_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000001"}}', true);
set local role authenticated;
select lives_ok($$ select public.submit_check_in('good') $$, 'Mum checks in late');
reset role;
select is((pg_temp.esc('30000000-0000-0000-0000-000000000001')).state::text, 'resolved', 'the late check-in resolves it');
select is((pg_temp.esc('30000000-0000-0000-0000-000000000001')).outcome, 'checked_in', 'outcome: checked in');
select is((select count(*)::int from public.notification where kind = 'escalation_resolved'), 2,
  'the family (who had been alerted) are told she checked in');

-- ---------------------------------------------------------------------------
-- Resolving by hand (circle E)
-- ---------------------------------------------------------------------------
select is((pg_temp.esc('30000000-0000-0000-0000-00000000000e')).state::text, 'circle_alerted', 'E walked the same states');
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000ae"}', true);
set local role authenticated;
select lives_ok(format('select public.claim_escalation(%L)', (select id from t_esc where circle_id = '30000000-0000-0000-0000-00000000000e')),
  'Erin claims E');
select throws_ok(format('select public.resolve_escalation(%L, %L)', (select id from t_esc where circle_id = '30000000-0000-0000-0000-00000000000e'), '  '),
  '22023', null, 'an outcome is required');
select lives_ok(format('select public.resolve_escalation(%L, %L)', (select id from t_esc where circle_id = '30000000-0000-0000-0000-00000000000e'),
  'She was in the garden'), 'Erin records how it ended');
select lives_ok(format('select public.resolve_escalation(%L, %L)', (select id from t_esc where circle_id = '30000000-0000-0000-0000-00000000000e'),
  'again'), 'resolving twice is harmless');
reset role;
select is((pg_temp.esc('30000000-0000-0000-0000-00000000000e')).outcome, 'She was in the garden', 'the first outcome is kept');
select ok(exists (select 1 from public.audit_event where action = 'escalation_resolved' and reason = 'She was in the garden'),
  'resolving is audited');

set local role anon;
select throws_ok(format('select public.claim_escalation(%L)', (select id from t_esc where circle_id = '30000000-0000-0000-0000-00000000000e')),
  '42501', null, 'anon cannot claim');
reset role;

-- The timer is scheduled (where pg_cron is available).
select ok(
  not exists (select 1 from pg_extension where extname = 'pg_cron')
  or exists (select 1 from cron.job where jobname = 'nell-advance-escalations' and schedule = '* * * * *'),
  'advance_escalations runs every minute');

select * from finish();
rollback;
