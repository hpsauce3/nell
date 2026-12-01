-- N-005: create_circle_for_caree
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-0000000000a1', 'new-carer@example.test'),
  ('a0000000-0000-0000-0000-0000000000a2', 'other@example.test');

-- Anonymous callers cannot run it.
set local role anon;
select throws_ok($$ select public.create_circle_for_caree('Sarah', 'Margaret', 'Mum') $$, '42501', null,
  'anon cannot create a circle');
reset role;

-- A new carer creates a circle.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a1"}', true);
set local role authenticated;
create temp table t_circle as select public.create_circle_for_caree(' Sarah ', 'Margaret', 'Mum') as id;
select is((select count(*)::int from public.circle), 1, 'the new carer can see their circle');
select is(private.circle_role_of((select id from t_circle))::text, 'family_owner', 'the carer is family owner');
select is((select display_label from public.circle_member where role = 'caree'), 'Mum', 'caree labelled as the family calls her');
select is((select display_label from public.circle_member where role = 'family_owner'), 'Sarah', 'carer name is trimmed');
select is((select count(*)::int from public.audit_event where action = 'create_circle'), 1, 'an audit event is written');
select is(array(select display_name from public.person order by 1), array['Margaret', 'Sarah'], 'carer and caree person rows exist');

-- A second circle reuses the carer's person and workspace.
select public.create_circle_for_caree('Sarah', 'Frank', 'Dad');
select is((select count(*)::int from public.circle), 2, 'a second circle is created');
select is((select count(*)::int from public.workspace), 1, 'the personal workspace is reused');
select is((select count(*)::int from public.person where display_name = 'Sarah'), 1, 'the carer person row is reused');

-- Validation
select throws_ok($$ select public.create_circle_for_caree('Sarah', '   ', 'Mum') $$, '22023', null, 'caree name is required');
select throws_ok($$ select public.create_circle_for_caree('', 'Margaret', 'Mum') $$, '22023', null, 'carer name is required');
reset role;

-- Another user sees none of it.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"a0000000-0000-0000-0000-0000000000a2"}', true);
set local role authenticated;
select is((select count(*)::int from public.circle), 0, 'another user cannot see the circles');
reset role;

-- An anonymous session (a phone mid-pairing) cannot create circles.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d9","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$ select public.create_circle_for_caree('X', 'Y', 'Z') $$, '42501', null, 'an anonymous session cannot create a circle');
reset role;

-- A caree device cannot create circles.
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"d0000000-0000-0000-0000-0000000000d1","app_metadata":{"caree_device_id":"40000000-0000-0000-0000-000000000001"}}', true);
set local role authenticated;
select throws_ok($$ select public.create_circle_for_caree('X', 'Y', 'Z') $$, '42501', null, 'a caree device cannot create circles');
reset role;

select * from finish();
rollback;
