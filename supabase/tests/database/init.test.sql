-- N-002: schema from the init migration exists, and with no policies yet, clients see nothing.
begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

select tables_are(
  'public',
  array[
    'person', 'workspace', 'workspace_member', 'circle', 'circle_member', 'agency_assignment',
    'caree_device', 'consent_setting', 'task', 'check_in', 'escalation', 'raised_item',
    'follow_up', 'conversation', 'audit_event', 'pairing_link', 'task_completion', 'notification'
  ],
  'public schema has exactly the Nell tables (pairing_link added in N-006)'
);

-- Every public table has RLS enabled (non-negotiable 1). Catches future tables too.
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity $$,
  'every public table has row-level security enabled'
);

-- Seed one circle as the service role (bypasses RLS).
insert into public.person (id, display_name) values
  ('00000000-0000-0000-0000-00000000000a', 'Margaret');
insert into public.workspace (id, type, name) values
  ('00000000-0000-0000-0000-0000000000b0', 'personal', 'Sarah''s family');
insert into public.circle (id, caree_id, owner_workspace_id) values
  ('00000000-0000-0000-0000-0000000000c0',
   '00000000-0000-0000-0000-00000000000a',
   '00000000-0000-0000-0000-0000000000b0');
insert into public.conversation (circle_id, transcript) values
  ('00000000-0000-0000-0000-0000000000c0', '[]');
insert into public.check_in (circle_id, day, mood, method) values
  ('00000000-0000-0000-0000-0000000000c0', current_date, 'good', 'tap');

-- Defaults and constraints
select is(
  (select timezone from public.circle limit 1), 'Europe/London', 'circle timezone defaults to London'
);
select is(
  (select checkin_by from public.circle limit 1), '09:15'::time, 'check-in window defaults to 09:15'
);
select ok(
  (select delete_transcript_after between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour'
     from public.conversation limit 1),
  'transcripts default to deletion after 7 days'
);
select throws_ok(
  $$ insert into public.check_in (circle_id, day, mood, method)
     values ('00000000-0000-0000-0000-0000000000c0', current_date, 'okay', 'tap') $$,
  '23505', null, 'only one check-in per circle per day'
);
select throws_ok(
  $$ insert into public.circle_member (circle_id, role)
     values ('00000000-0000-0000-0000-0000000000c0', 'family') $$,
  '23514', null, 'circle member needs a person or an organisation'
);

-- Anonymous: sees nothing, can write nothing.
set local role anon;
select is_empty('select 1 from public.person', 'anon cannot read person');
select is_empty('select 1 from public.circle', 'anon cannot read circle');
select is_empty('select 1 from public.check_in', 'anon cannot read check_in');
select throws_ok(
  'select 1 from public.conversation', '42501', null, 'anon has no privileges on conversation'
);
select throws_ok(
  $$ insert into public.person (display_name) values ('Intruder') $$,
  '42501', null, 'anon cannot insert person'
);
reset role;

-- Signed-in user with no policies yet: same.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000ff","role":"authenticated"}';
select is_empty('select 1 from public.person', 'authenticated cannot read person (no policy yet)');
select is_empty('select 1 from public.circle', 'authenticated cannot read circle (no policy yet)');
select is_empty('select 1 from public.check_in', 'authenticated cannot read check_in (no policy yet)');
select is_empty('select 1 from public.task', 'authenticated cannot read task (no policy yet)');
select is_empty('select 1 from public.raised_item', 'authenticated cannot read raised_item (no policy yet)');
select is_empty('select 1 from public.audit_event', 'authenticated cannot read audit_event (no policy yet)');
select throws_ok(
  'select 1 from public.conversation', '42501', null, 'authenticated has no privileges on conversation'
);
select throws_ok(
  $$ insert into public.check_in (circle_id, day, mood, method)
     values ('00000000-0000-0000-0000-0000000000c0', current_date + 1, 'good', 'tap') $$,
  '42501', null, 'authenticated cannot insert check_in (no policy yet)'
);
reset role;

-- Service role still sees the data (it bypasses RLS).
select is((select count(*)::int from public.person), 1, 'service role sees person rows');
select is((select count(*)::int from public.conversation), 1, 'service role sees conversation rows');

select * from finish();
rollback;
