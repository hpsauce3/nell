-- N-003: row-level security. For every role, what it can and cannot see, table by table.
--
-- Two circles:
--   A  Margaret (caree). Family: Sarah (owner), Tom. Agencies: Brightside (active; Alice
--      assigned), Careway (pending, caree hasn't agreed; Carl assigned). Devices: one active,
--      one revoked.
--   B  Peter (caree). Family: Fiona (owner). Bob (Brightside) is assigned to B, but
--      Brightside is not a member of B, so the assignment grants nothing.
-- Others: Olivia (Brightside admin, not assigned), Stranger (signed in, no memberships), anon.
--
-- Every actor is checked against every circle-scoped table in BOTH circles, so each row of
-- the matrix is an allow test (their circle) and a deny test (the other circle).
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------------------------------------------------------------------------
-- Test harness (rolled back with everything else)
-- ---------------------------------------------------------------------------
create schema tests;
grant usage on schema tests to anon, authenticated;

create table tests.actor (name text primary key, claims jsonb not null);
create table tests.expect (actor text, tbl text, circle text, n int);
create table tests.expect_names (actor text, tbl text, names text[]);
grant select on tests.actor, tests.expect, tests.expect_names to anon, authenticated;

-- Count rows of `tbl` the CURRENT role can see in a circle (security invoker, so RLS applies).
create function tests.visible(tbl text, circle text) returns int
language plpgsql as $$
declare
  n int;
  cid uuid := case circle when 'A' then '30000000-0000-0000-0000-000000000001'::uuid
                          else '30000000-0000-0000-0000-000000000002'::uuid end;
begin
  execute format('select count(*) from public.%I where %I = $1', tbl,
                 case tbl when 'circle' then 'id' else 'circle_id' end)
    into n using cid;
  return n;
end $$;

-- Sorted names the current role can see in person / workspace.
create function tests.names(tbl text) returns text[]
language plpgsql as $$
declare r text[];
begin
  if tbl = 'person' then
    select coalesce(array_agg(display_name order by display_name), '{}') into r from public.person;
  else
    select coalesce(array_agg(name order by name), '{}') into r from public.workspace;
  end if;
  return r;
end $$;

-- Become an actor for the rest of the transaction (until `reset role`).
create function tests.login(who text) returns void
language plpgsql as $$
declare c jsonb;
begin
  select claims into strict c from tests.actor where name = who;
  perform set_config('request.jwt.claims', c::text, true);
  perform set_config('role', c ->> 'role', true);
end $$;

grant execute on all functions in schema tests to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Fixtures (as the migration owner, which bypasses RLS)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000002', 'sarah@example.test'),
  ('a0000000-0000-0000-0000-000000000003', 'tom@example.test'),
  ('a0000000-0000-0000-0000-000000000004', 'alice@example.test'),
  ('a0000000-0000-0000-0000-000000000005', 'bob@example.test'),
  ('a0000000-0000-0000-0000-000000000006', 'olivia@example.test'),
  ('a0000000-0000-0000-0000-000000000007', 'carl@example.test'),
  ('a0000000-0000-0000-0000-000000000009', 'fiona@example.test'),
  ('a0000000-0000-0000-0000-00000000000a', 'stranger@example.test');

insert into public.person (id, auth_user_id, display_name) values
  ('10000000-0000-0000-0000-000000000001', null, 'Margaret'),
  ('10000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'Sarah'),
  ('10000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000003', 'Tom'),
  ('10000000-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000004', 'Alice'),
  ('10000000-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000005', 'Bob'),
  ('10000000-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000006', 'Olivia'),
  ('10000000-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000007', 'Carl'),
  ('10000000-0000-0000-0000-000000000008', null, 'Peter'),
  ('10000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-000000000009', 'Fiona'),
  ('10000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-00000000000a', 'Stranger');

insert into public.workspace (id, type, name) values
  ('20000000-0000-0000-0000-000000000001', 'personal', 'Family A'),
  ('20000000-0000-0000-0000-000000000002', 'organisation', 'Brightside'),
  ('20000000-0000-0000-0000-000000000003', 'organisation', 'Careway'),
  ('20000000-0000-0000-0000-000000000004', 'personal', 'Family B');

insert into public.workspace_member (workspace_id, person_id, role) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'owner'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'member'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000006', 'admin'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000004', 'care_worker'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000005', 'care_worker'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000007', 'care_worker'),
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000009', 'owner');

insert into public.circle (id, caree_id, owner_workspace_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000004');

insert into public.circle_member (circle_id, person_id, organisation_id, role, display_label, status) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', null, 'caree', 'Margaret', 'active'),
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', null, 'family_owner', 'Sarah', 'active'),
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', null, 'family', 'Tom', 'active'),
  ('30000000-0000-0000-0000-000000000001', null, '20000000-0000-0000-0000-000000000002', 'agency', 'Brightside', 'active'),
  ('30000000-0000-0000-0000-000000000001', null, '20000000-0000-0000-0000-000000000003', 'agency', 'Careway', 'pending'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', null, 'caree', 'Peter', 'active'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000009', null, 'family_owner', 'Fiona', 'active');

insert into public.agency_assignment (circle_id, person_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004'),  -- Alice → A
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000007'),  -- Carl → A (Careway pending)
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000005');  -- Bob → B (Brightside not in B)

insert into public.caree_device (id, circle_id, token_hash, revoked_at) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'hash-a', null),
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'hash-a-old', now() - interval '1 day'),
  ('40000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000002', 'hash-b', null);

insert into public.consent_setting (id, circle_id, topic, level) values
  ('50000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'unwell', 'tell'),
  ('50000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'appointments', 'tell'),
  ('50000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001', 'mood', 'ask_first'),
  ('50000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000001', 'needs', 'private'),
  ('50000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000002', 'unwell', 'tell');

-- Noon today and noon tomorrow, London time (safe whatever time the suite runs).
create temp table t_when as
select (date_trunc('day', now() at time zone 'Europe/London') + interval '12 hours') at time zone 'Europe/London' as today,
       (date_trunc('day', now() at time zone 'Europe/London') + interval '36 hours') at time zone 'Europe/London' as tomorrow;

insert into public.task (circle_id, title, due_at, source, created_by)
select '30000000-0000-0000-0000-000000000001'::uuid, 'Tablets', today, 'routine'::public.task_source, null::uuid from t_when
union all select '30000000-0000-0000-0000-000000000001', 'GP appointment', tomorrow, 'carer', '10000000-0000-0000-0000-000000000002' from t_when
union all select '30000000-0000-0000-0000-000000000001', 'Brightside visit', tomorrow, 'agency', '10000000-0000-0000-0000-000000000004' from t_when
union all select '30000000-0000-0000-0000-000000000001', 'Ring the plumber', null, 'carer', '10000000-0000-0000-0000-000000000003' from t_when
union all select '30000000-0000-0000-0000-000000000001', 'Careway visit', tomorrow, 'agency', '10000000-0000-0000-0000-000000000007' from t_when
union all select '30000000-0000-0000-0000-000000000002', 'Tablets', today, 'routine', null from t_when;

insert into public.check_in (circle_id, day, mood, method) values
  ('30000000-0000-0000-0000-000000000001', current_date, 'good', 'tap'),
  ('30000000-0000-0000-0000-000000000002', current_date, 'okay', 'tap');

insert into public.escalation (circle_id, kind) values
  ('30000000-0000-0000-0000-000000000001', 'missed_checkin'),
  ('30000000-0000-0000-0000-000000000001', 'help'),
  ('30000000-0000-0000-0000-000000000002', 'missed_checkin');

insert into public.raised_item (id, circle_id, topic, consent_setting_id, title) values
  ('60000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'unwell', '50000000-0000-0000-0000-000000000001', 'Mum mentioned her knee hurts'),
  ('60000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', 'unwell', '50000000-0000-0000-0000-000000000005', 'Peter has a cough');

insert into public.follow_up (circle_id, text, raised_item_id) values
  ('30000000-0000-0000-0000-000000000001', 'Ring Mum after her GP visit', '60000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', 'Check on Peter''s cough', '60000000-0000-0000-0000-000000000002');

insert into public.conversation (circle_id, summary, transcript) values
  ('30000000-0000-0000-0000-000000000001', 'Chatted about the garden', '[]'),
  ('30000000-0000-0000-0000-000000000002', 'Talked about football', '[]');

insert into public.audit_event (circle_id, workspace_id, actor_id, action) values
  ('30000000-0000-0000-0000-000000000001', null, '10000000-0000-0000-0000-000000000002', 'add_task'),
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000006', 'assign_staff'),
  ('30000000-0000-0000-0000-000000000002', null, '10000000-0000-0000-0000-000000000009', 'add_task');

insert into public.pairing_link (circle_id, code_hash, created_by) values
  ('30000000-0000-0000-0000-000000000001', 'hash-link-a', '10000000-0000-0000-0000-000000000002'),
  ('30000000-0000-0000-0000-000000000002', 'hash-link-b', '10000000-0000-0000-0000-000000000009');

insert into public.task_completion (task_id, day, circle_id)
select id, current_date, circle_id from public.task
where circle_id in ('30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002')
  and title = 'Tablets';

insert into public.notification (circle_id, recipient_person_id, recipient_device_id, kind) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', null, 'missed_checkin_alert'),
  ('30000000-0000-0000-0000-000000000001', null, '40000000-0000-0000-0000-000000000001', 'checkin_nudge'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000009', null, 'missed_checkin_alert');

-- ---------------------------------------------------------------------------
-- Actors
-- ---------------------------------------------------------------------------
insert into tests.actor (name, claims) values
  ('sarah',    '{"role":"authenticated","sub":"a0000000-0000-0000-0000-000000000002"}'),
  ('tom',      '{"role":"authenticated","sub":"a0000000-0000-0000-0000-000000000003"}'),
  ('alice',    '{"role":"authenticated","sub":"a0000000-0000-0000-0000-000000000004"}'),
  ('bob',      '{"role":"authenticated","sub":"a0000000-0000-0000-0000-000000000005"}'),
  ('olivia',   '{"role":"authenticated","sub":"a0000000-0000-0000-0000-000000000006"}'),
  ('carl',     '{"role":"authenticated","sub":"a0000000-0000-0000-0000-000000000007"}'),
  ('fiona',    '{"role":"authenticated","sub":"a0000000-0000-0000-0000-000000000009"}'),
  ('stranger', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-00000000000a"}'),
  -- Caree devices: their own auth user (no person row), device id in server-set app_metadata.
  ('device',   '{"role":"authenticated","sub":"d0000000-0000-0000-0000-000000000001","app_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000001"}}'),
  ('revoked',  '{"role":"authenticated","sub":"d0000000-0000-0000-0000-000000000002","app_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000002"}}'),
  -- A signed-in user who put a device id in user_metadata (which users CAN edit) gets nothing.
  ('spoofer',  '{"role":"authenticated","sub":"a0000000-0000-0000-0000-00000000000a","user_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000001"}}'),
  ('anon',     '{"role":"anon"}');

-- ---------------------------------------------------------------------------
-- Expected visible row counts: actor × table × circle
-- Columns: circle, circle_member, agency_assignment, caree_device, consent_setting, task,
--          check_in, escalation, raised_item, follow_up, audit_event, pairing_link, task_completion,
--          notification (recipients only: Sarah and the phone in A, Fiona in B)
-- Fixture totals    A: 1 5 2 2 4 5 1 2 1 1 2 1 1 2     B: 1 2 1 1 1 1 1 1 1 1 1 1 1 1
-- ---------------------------------------------------------------------------
create temp table t_matrix (actor text, circle text, counts int[]);
insert into t_matrix values
  --                    cir cm  aa  dev con task chk esc rai fu  aud pair done note
  ('sarah',    'A', '{1,  5,  2,  0,  4,  5,   1,  2,  1,  1,  2,  1,  1,  1}'),
  ('sarah',    'B', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('tom',      'A', '{1,  5,  2,  0,  4,  5,   1,  2,  1,  1,  0,  1,  1,  0}'),
  ('tom',      'B', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('alice',    'A', '{1,  0,  1,  0,  0,  2,   1,  2,  0,  0,  0,  0,  1,  0}'),
  ('alice',    'B', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('bob',      'A', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('bob',      'B', '{0,  0,  1,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('olivia',   'A', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  1,  0,  0,  0}'),
  ('olivia',   'B', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('carl',     'A', '{0,  0,  1,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('carl',     'B', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('fiona',    'A', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('fiona',    'B', '{1,  2,  1,  0,  1,  1,   1,  1,  1,  1,  1,  1,  1,  1}'),
  ('stranger', 'A', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('stranger', 'B', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('device',   'A', '{1,  5,  0,  1,  4,  5,   1,  0,  0,  0,  0,  0,  1,  1}'),
  ('device',   'B', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('revoked',  'A', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('revoked',  'B', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('spoofer',  'A', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('spoofer',  'B', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('anon',     'A', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}'),
  ('anon',     'B', '{0,  0,  0,  0,  0,  0,   0,  0,  0,  0,  0,  0,  0,  0}');

insert into tests.expect (actor, tbl, circle, n)
select m.actor, t.tbl, m.circle, m.counts[t.i]
from t_matrix m
cross join unnest(array['circle', 'circle_member', 'agency_assignment', 'caree_device',
                        'consent_setting', 'task', 'check_in', 'escalation', 'raised_item',
                        'follow_up', 'audit_event', 'pairing_link', 'task_completion', 'notification']) with ordinality as t(tbl, i);

insert into tests.expect_names (actor, tbl, names) values
  ('sarah',    'person',    '{Alice,Carl,Margaret,Sarah,Tom}'),
  ('sarah',    'workspace', '{Brightside,Careway,"Family A"}'),
  ('tom',      'person',    '{Alice,Carl,Margaret,Sarah,Tom}'),
  ('tom',      'workspace', '{Brightside,Careway,"Family A"}'),
  ('alice',    'person',    '{Alice,Bob,Margaret,Olivia}'),
  ('alice',    'workspace', '{Brightside}'),
  ('bob',      'person',    '{Alice,Bob,Olivia}'),
  ('bob',      'workspace', '{Brightside}'),
  ('olivia',   'person',    '{Alice,Bob,Olivia}'),
  ('olivia',   'workspace', '{Brightside}'),
  ('carl',     'person',    '{Carl}'),
  ('carl',     'workspace', '{Careway}'),
  ('fiona',    'person',    '{Bob,Fiona,Peter}'),
  ('fiona',    'workspace', '{"Family B"}'),
  ('stranger', 'person',    '{Stranger}'),
  ('stranger', 'workspace', '{}'),
  ('device',   'person',    '{Margaret,Sarah,Tom}'),
  ('device',   'workspace', '{Brightside,Careway}'),
  ('revoked',  'person',    '{}'),
  ('revoked',  'workspace', '{}'),
  ('spoofer',  'person',    '{Stranger}'),
  ('spoofer',  'workspace', '{}'),
  ('anon',     'person',    '{}'),
  ('anon',     'workspace', '{}');

-- workspace_member is not circle-scoped: expected total visible rows per actor.
create temp table t_wm (actor text, n int);
insert into t_wm values
  ('sarah', 2), ('tom', 2), ('alice', 3), ('bob', 3), ('olivia', 3), ('carl', 1), ('fiona', 1),
  ('stranger', 0), ('device', 0), ('revoked', 0), ('spoofer', 0), ('anon', 0);
create table tests.expect_wm as select * from t_wm;
grant select on tests.expect_wm to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Structural checks
-- ---------------------------------------------------------------------------
select is_empty(
  $$ select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'conversation'
       and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) $$,
  'every public table except conversation has at least one policy'
);
select is_empty(
  $$ select tablename || ' ' || cmd from pg_policies where schemaname = 'public' and cmd <> 'SELECT' $$,
  'no client write policies: writes go through RPC functions'
);
select is_empty(
  $$ select tablename from pg_policies where schemaname = 'public' and tablename = 'conversation' $$,
  'conversation has no policies'
);
select is_empty(
  $$ select tablename || ' ' || array_to_string(roles, ',') from pg_policies
     where schemaname = 'public' and not roles @> array['authenticated'::name] $$,
  'every policy applies to signed-in users only (none to anon or public)'
);

-- ---------------------------------------------------------------------------
-- The matrix, one actor at a time
-- ---------------------------------------------------------------------------
create function tests.run_matrix(who text) returns setof text
language plpgsql as $$
declare e record; w record;
begin
  for e in select * from tests.expect where actor = who order by tbl, circle loop
    return next is(tests.visible(e.tbl, e.circle), e.n,
                   format('%s sees %s %s row(s) of %s in circle %s', who,
                          case when e.n = 0 then 'no' else 'exactly' end, e.n, e.tbl, e.circle));
  end loop;
  for w in select * from tests.expect_names where actor = who order by tbl loop
    return next is(tests.names(w.tbl), w.names, format('%s sees exactly these %s rows', who, w.tbl));
  end loop;
  return next is((select count(*)::int from public.workspace_member),
                 (select n from tests.expect_wm where actor = who),
                 format('%s sees the right workspace_member rows', who));
end $$;
grant execute on function tests.run_matrix(text) to anon, authenticated;

select tests.login('sarah');    select tests.run_matrix('sarah');    reset role;
select tests.login('tom');      select tests.run_matrix('tom');      reset role;
select tests.login('alice');    select tests.run_matrix('alice');    reset role;
select tests.login('bob');      select tests.run_matrix('bob');      reset role;
select tests.login('olivia');   select tests.run_matrix('olivia');   reset role;
select tests.login('carl');     select tests.run_matrix('carl');     reset role;
select tests.login('fiona');    select tests.run_matrix('fiona');    reset role;
select tests.login('stranger'); select tests.run_matrix('stranger'); reset role;
select tests.login('device');   select tests.run_matrix('device');   reset role;
select tests.login('revoked');  select tests.run_matrix('revoked');  reset role;
select tests.login('spoofer');  select tests.run_matrix('spoofer');  reset role;
select tests.login('anon');     select tests.run_matrix('anon');     reset role;

-- ---------------------------------------------------------------------------
-- Transcripts: no client can touch conversation at all
-- ---------------------------------------------------------------------------
select tests.login('sarah');
select throws_ok('select 1 from public.conversation', '42501', null, 'family owner cannot read conversations');
reset role;
select tests.login('device');
select throws_ok('select 1 from public.conversation', '42501', null, 'caree device cannot read conversations');
reset role;
select tests.login('anon');
select throws_ok('select 1 from public.conversation', '42501', null, 'anon cannot read conversations');
reset role;

-- ---------------------------------------------------------------------------
-- No direct writes (RPC only), even to your own circle
-- ---------------------------------------------------------------------------
select tests.login('sarah');
select throws_ok(
  $$ insert into public.task (circle_id, title, source) values ('30000000-0000-0000-0000-000000000001', 'x', 'carer') $$,
  '42501', null, 'family owner cannot insert tasks directly');
select is_empty($$ update public.task set title = 'changed' returning id $$, 'family owner cannot update tasks directly');
select is_empty($$ delete from public.check_in returning id $$, 'family owner cannot delete check-ins directly');
select is_empty($$ update public.circle_member set status = 'active' returning id $$, 'family owner cannot approve an agency directly');
reset role;

select tests.login('alice');
select throws_ok(
  $$ insert into public.check_in (circle_id, day, mood, method) values ('30000000-0000-0000-0000-000000000001', current_date + 1, 'good', 'tap') $$,
  '42501', null, 'agency staff cannot insert check-ins directly');
select is_empty($$ update public.escalation set state = 'resolved' returning id $$, 'agency staff cannot resolve escalations directly');
reset role;

select tests.login('device');
select throws_ok(
  $$ insert into public.check_in (circle_id, day, mood, method) values ('30000000-0000-0000-0000-000000000001', current_date + 1, 'good', 'tap') $$,
  '42501', null, 'caree device cannot insert check-ins directly (submit_check_in comes later)');
select is_empty($$ update public.task set done_at = now() returning id $$, 'caree device cannot tick tasks directly (tick_task comes later)');
select is_empty($$ update public.caree_device set revoked_at = null returning id $$, 'a device cannot un-revoke devices');
reset role;

select tests.login('stranger');
select throws_ok(
  $$ insert into public.circle_member (circle_id, person_id, role) values ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 'family') $$,
  '42501', null, 'a stranger cannot add themselves to a circle');
select throws_ok(
  $$ insert into public.person (display_name) values ('Me') $$,
  '42501', null, 'a stranger cannot create person rows directly');
reset role;

select tests.login('anon');
select throws_ok(
  $$ insert into public.audit_event (action) values ('forged') $$,
  '42501', null, 'anon cannot write audit events');
reset role;

-- Nothing above changed any data (as the owner, after all those attempts).
select is((select count(*)::int from public.task where title = 'changed' or done_at is not null), 0, 'no task was changed by a client');
select is((select count(*)::int from public.check_in), 2, 'no check-in was added or deleted by a client');
select is((select count(*)::int from public.caree_device where revoked_at is not null), 1, 'revoked device stays revoked');

-- ---------------------------------------------------------------------------
-- Helpers are not reachable by anon, and private is not an API schema
-- ---------------------------------------------------------------------------
select tests.login('anon');
select throws_ok('select private.current_person_id()', '42501', null, 'anon cannot call private helpers');
reset role;
select tests.login('sarah');
select is(private.circle_role_of('30000000-0000-0000-0000-000000000001')::text, 'family_owner', 'circle_role_of: Sarah is family_owner of A');
select is(private.circle_role_of('30000000-0000-0000-0000-000000000002')::text, null::text, 'circle_role_of: Sarah has no role in B');
reset role;
select tests.login('alice');
select is(private.circle_role_of('30000000-0000-0000-0000-000000000001')::text, 'agency', 'circle_role_of: Alice is agency in A');
reset role;
select tests.login('device');
select is(private.circle_role_of('30000000-0000-0000-0000-000000000001')::text, 'caree', 'circle_role_of: the device is caree in A');
reset role;

select * from finish();
rollback;
