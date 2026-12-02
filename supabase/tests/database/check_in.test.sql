-- N-009: default consent, submit_check_in, checkin_status
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-0000000000a2', 'sarah@example.test'),
  ('a0000000-0000-0000-0000-0000000000a4', 'alice@example.test'),
  ('a0000000-0000-0000-0000-0000000000a9', 'fiona@example.test');

-- A circle made the normal way gets default consent.
create temp table t_circle (id uuid);
grant all on t_circle to authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
insert into t_circle select public.create_circle_for_caree('Sarah', 'Margaret', 'Mum');
reset role;

select is((select count(*)::int from public.consent_setting where circle_id = (select id from t_circle)), 4,
  'a new circle gets a consent setting for each of the four topics');
select is((select array_agg(distinct level::text) from public.consent_setting where circle_id = (select id from t_circle)),
  array['ask_first'], 'every default is ask first');
select is((select count(*)::int from public.consent_setting
           where circle_id = (select id from t_circle) and approved_by_caree_at is null), 4,
  'defaults are not yet approved by the caree');
select ok((select bool_and(proposed_by is not null) from public.consent_setting where circle_id = (select id from t_circle)),
  'defaults record who proposed them');

-- A paired phone for that circle.
insert into public.caree_device (id, circle_id, token_hash)
select '40000000-0000-0000-0000-000000000001', id, 'hash-a' from t_circle;

-- A second circle (Fiona's) with a 'private' mood setting, made directly.
insert into public.person (id, auth_user_id, display_name) values
  ('10000000-0000-0000-0000-000000000008', null, 'Peter'),
  ('10000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-0000000000a9', 'Fiona');
insert into public.workspace (id, type, name) values ('20000000-0000-0000-0000-000000000004', 'personal', 'Family B');
insert into public.circle (id, caree_id, owner_workspace_id) values
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000004');
insert into public.circle_member (circle_id, person_id, role, display_label) values
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', 'caree', 'Dad'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000009', 'family_owner', 'Fiona');
insert into public.consent_setting (circle_id, topic, level, version) values
  ('30000000-0000-0000-0000-000000000002', 'mood', 'ask_first', 1),
  ('30000000-0000-0000-0000-000000000002', 'mood', 'private', 2);
insert into public.caree_device (id, circle_id, token_hash) values
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', 'hash-b');

-- ---------------------------------------------------------------------------
-- Status before checking in
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select ok((select state in ('waiting', 'missed') from public.checkin_status((select id from t_circle))),
  'before a check-in, the state is waiting or missed (depending on the time of day)');
select is((select checkin_by from public.checkin_status((select id from t_circle))), '09:15'::time,
  'status carries the check-in time');
reset role;

-- ---------------------------------------------------------------------------
-- Checking in from the phone
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true,"app_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000001"}}', true);
set local role authenticated;
select lives_ok($$ select public.submit_check_in('good') $$, 'the phone checks in');
select is((select state from public.checkin_status((select id from t_circle))), 'checked_in',
  'the phone sees its own state as checked in');
select lives_ok($$ select public.submit_check_in('low') $$, 'changing the answer the same day is allowed');
reset role;

select is((select count(*)::int from public.check_in where circle_id = (select id from t_circle)), 1,
  'still one check-in for the day');
select is((select mood::text from public.check_in where circle_id = (select id from t_circle)), 'low',
  'the later answer replaces the earlier one');
select is((select count(*)::int from public.raised_item), 0,
  '"Not so good" without her yes raises nothing');

-- Her yes
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true,"app_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000001"}}', true);
set local role authenticated;
select throws_ok($$ select public.submit_check_in('low', true, '') $$, '22023', null,
  'sharing needs the carer-facing title');
select lives_ok($$ select public.submit_check_in('low', true, 'Margaret isn''t feeling so good this morning.') $$,
  'she says yes to letting the family know');
select lives_ok($$ select public.submit_check_in('low', true, 'Margaret isn''t feeling so good this morning.') $$,
  'saying yes twice is harmless');
reset role;

select is((select count(*)::int from public.raised_item where circle_id = (select id from t_circle)), 1,
  'one raised item for the day, however many times she says yes');
select is((select topic::text from public.raised_item), 'mood', 'the raised item is about mood');
select is((select consent_setting_id from public.raised_item),
          (select id from public.consent_setting where circle_id = (select id from t_circle) and topic = 'mood'),
  'the raised item references the consent setting that allowed it');
select ok((select count(*) from public.audit_event where action = 'raise_item' and reason like '%ask_first v1%') = 1,
  'the raised item is audited with the consent level and version');
select ok((select count(*) from public.audit_event where action = 'check_in') >= 3, 'each check-in is audited');

-- Family see the check-in and the raised item.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select is((select state from public.checkin_status((select id from t_circle))), 'checked_in', 'Sarah sees Mum has checked in');
select is((select mood::text from public.checkin_status((select id from t_circle))), 'low', 'Sarah sees the mood');
select is((select count(*)::int from public.raised_item), 1, 'Sarah sees the raised item');
select throws_ok($$ select public.submit_check_in('good') $$, '42501', null, 'a carer cannot check in for her');
reset role;

-- ---------------------------------------------------------------------------
-- 'private' wins even with her yes
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d2","is_anonymous":true,"app_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000002"}}', true);
set local role authenticated;
select lives_ok($$ select public.submit_check_in('low', true, 'Peter isn''t feeling so good.') $$,
  'a phone in a circle with private mood can still check in');
select is((select count(*)::int from public.checkin_status((select id from t_circle))), 0,
  'a phone gets no status for another circle');
reset role;
select is((select count(*)::int from public.raised_item where circle_id = '30000000-0000-0000-0000-000000000002'), 0,
  'the latest consent version (private) means nothing is raised');

-- ---------------------------------------------------------------------------
-- Others
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a9"}', true);
set local role authenticated;
select is((select count(*)::int from public.checkin_status((select id from t_circle))), 0,
  'family of another circle get no status for this circle');
reset role;
set local role anon;
select throws_ok($$ select public.submit_check_in('good') $$, '42501', null, 'anon cannot check in');
reset role;

-- Realtime
select ok(
  not exists (select 1 from pg_publication where pubname = 'supabase_realtime')
  or (select count(*) from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename in ('check_in', 'raised_item')) = 2,
  'check_in and raised_item are published for realtime');

select * from finish();
rollback;
