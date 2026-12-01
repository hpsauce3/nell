-- N-006: issue_pairing_link / redeem_pairing_link
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- Fixtures: Sarah owns circle A (Margaret); Fiona owns circle B. Two fresh anonymous phones.
insert into auth.users (id, email, is_anonymous) values
  ('a0000000-0000-0000-0000-0000000000a2', 'sarah@example.test', false),
  ('a0000000-0000-0000-0000-0000000000a9', 'fiona@example.test', false),
  ('d0000000-0000-0000-0000-0000000000d1', null, true),
  ('d0000000-0000-0000-0000-0000000000d2', null, true),
  ('d0000000-0000-0000-0000-0000000000d3', null, true);

insert into public.person (id, auth_user_id, display_name) values
  ('10000000-0000-0000-0000-000000000001', null, 'Margaret'),
  ('10000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-0000000000a2', 'Sarah'),
  ('10000000-0000-0000-0000-000000000008', null, 'Peter'),
  ('10000000-0000-0000-0000-000000000009', 'a0000000-0000-0000-0000-0000000000a9', 'Fiona');
insert into public.workspace (id, type, name) values
  ('20000000-0000-0000-0000-000000000001', 'personal', 'Family A'),
  ('20000000-0000-0000-0000-000000000004', 'personal', 'Family B');
insert into public.circle (id, caree_id, owner_workspace_id) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', '20000000-0000-0000-0000-000000000004');
insert into public.circle_member (circle_id, person_id, role, display_label) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'caree', 'Mum'),
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'family_owner', 'Sarah'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000008', 'caree', 'Dad'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000009', 'family_owner', 'Fiona');

create temp table t_code (code text);
grant all on t_code to authenticated;

-- ---------------------------------------------------------------------------
-- Issuing
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select * from public.issue_pairing_link('30000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'anon cannot issue a pairing link');
reset role;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a9"}', true);
set local role authenticated;
select throws_ok($$ select * from public.issue_pairing_link('30000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'family of another circle cannot issue a link for circle A');
reset role;

select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
insert into t_code select code from public.issue_pairing_link('30000000-0000-0000-0000-000000000001');
select matches((select code from t_code), '^[A-HJ-NP-Z2-9]{8}$', 'code is 8 characters without 0, O, 1 or I');
select is((select count(*)::int from public.pairing_link), 1, 'Sarah can see her circle''s link');
select isnt((select code_hash from public.pairing_link), (select code from t_code), 'the plain code is not stored');
select ok((select expires_at between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute'
           from public.pairing_link), 'link expires after 24 hours');

-- A second code cancels the first.
create temp table t_old as select code from t_code;
grant all on t_old to authenticated;
delete from t_code;
insert into t_code select code from public.issue_pairing_link('30000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.pairing_link where expires_at > now()), 1,
  'issuing a new code leaves only one live code');
reset role;

select is((select count(*)::int from public.audit_event where action = 'issue_pairing_link'), 2,
  'each issued link is audited');

-- Fiona cannot see circle A's links.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a9"}', true);
set local role authenticated;
select is((select count(*)::int from public.pairing_link), 0, 'family of another circle cannot see circle A''s links');
reset role;

-- ---------------------------------------------------------------------------
-- Redeeming
-- ---------------------------------------------------------------------------
-- A carer's own (non-anonymous) account cannot become a device.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2","is_anonymous":false}', true);
set local role authenticated;
select throws_ok(format('select public.redeem_pairing_link(%L)', (select code from t_code)),
  '42501', null, 'a carer account cannot redeem a pairing code');
reset role;

-- Phone 1: wrong code, old (cancelled) code, then the live code typed sloppily.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$ select public.redeem_pairing_link('ZZZZZZZZ') $$, '22023', null, 'a wrong code is refused');
select throws_ok(format('select public.redeem_pairing_link(%L)', (select code from t_old)),
  '22023', null, 'a cancelled code is refused');
select is(
  public.redeem_pairing_link(lower(substr((select code from t_code), 1, 4)) || '-' || substr((select code from t_code), 5) || ' '),
  '30000000-0000-0000-0000-000000000001'::uuid,
  'the live code works, typed in lower case with a dash and a space');
reset role;

select is((select count(*)::int from public.caree_device where circle_id = '30000000-0000-0000-0000-000000000001'), 1,
  'a caree_device row is created');
select is(
  (select raw_app_meta_data ->> 'caree_device_id' from auth.users where id = 'd0000000-0000-0000-0000-0000000000d1'),
  (select id::text from public.caree_device where circle_id = '30000000-0000-0000-0000-000000000001'),
  'the phone''s app_metadata now carries its device id');
select ok((select used_at is not null and used_device_id is not null from public.pairing_link where expires_at > now() - interval '1 minute' and used_at is not null),
  'the link is marked used by that device');
select is((select count(*)::int from public.audit_event where action = 'pair_device'), 1, 'pairing is audited');

-- Phone 2 cannot reuse the same code.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d2","is_anonymous":true}', true);
set local role authenticated;
select throws_ok(format('select public.redeem_pairing_link(%L)', (select code from t_code)),
  '22023', null, 'a used code cannot be redeemed again');
reset role;

-- Phone 1, with its refreshed JWT, now sees circle A as the caree device (N-003 RLS).
select set_config('request.jwt.claims', format(
  '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true,"app_metadata":{"caree_device_id":"%s"}}',
  (select id from public.caree_device where circle_id = '30000000-0000-0000-0000-000000000001')), true);
set local role authenticated;
select is((select count(*)::int from public.circle), 1, 'the paired phone sees its circle');
select is((select display_label from public.circle_member where role = 'caree'), 'Mum', 'the paired phone sees the caree');
select throws_ok($$ select public.redeem_pairing_link('ABCDEFGH') $$, '42501', null, 'a paired phone cannot pair again');
select throws_ok($$ select * from public.issue_pairing_link('30000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'a caree device cannot issue pairing links');
reset role;

-- Expired codes are refused.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
delete from t_code;
insert into t_code select code from public.issue_pairing_link('30000000-0000-0000-0000-000000000001');
reset role;
update public.pairing_link set expires_at = now() - interval '1 second' where used_at is null;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d3","is_anonymous":true}', true);
set local role authenticated;
select throws_ok(format('select public.redeem_pairing_link(%L)', (select code from t_code)),
  '22023', null, 'an expired code is refused');
reset role;

-- Revoking the device cuts access at once, even with the same JWT.
update public.caree_device set revoked_at = now() where circle_id = '30000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', format(
  '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","is_anonymous":true,"app_metadata":{"caree_device_id":"%s"}}',
  (select id from public.caree_device where circle_id = '30000000-0000-0000-0000-000000000001')), true);
set local role authenticated;
select is((select count(*)::int from public.circle), 0, 'a revoked phone sees nothing');
reset role;

select * from finish();
rollback;
