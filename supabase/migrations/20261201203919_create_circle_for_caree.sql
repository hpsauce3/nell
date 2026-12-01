-- N-005: a signed-in carer creates a circle for the person they look after.
--
-- create_circle_for_caree(carer_name, caree_name, caree_label) → circle id
--   * creates the caller's `person` row on first use (linked to auth.uid()), or reuses it
--   * reuses the caller's personal workspace, or creates one
--   * creates the caree's person row, the circle, and two circle members:
--       caree         display_label = what the family calls them ("Mum")
--       family_owner  display_label = what the caree calls the carer ("Sarah")
--   * writes an audit_event
-- Caree devices and anonymous callers are refused.

create function public.create_circle_for_caree(
  p_carer_name text,
  p_caree_name text,
  p_caree_label text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_carer_name text := nullif(btrim(p_carer_name), '');
  v_caree_name text := nullif(btrim(p_caree_name), '');
  v_caree_label text := coalesce(nullif(btrim(p_caree_label), ''), nullif(btrim(p_caree_name), ''));
  v_person_id uuid;
  v_workspace_id uuid;
  v_caree_id uuid;
  v_circle_id uuid;
begin
  if v_uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if (auth.jwt() -> 'app_metadata' ->> 'caree_device_id') is not null then
    raise exception 'a caree device cannot create circles' using errcode = '42501';
  end if;
  if v_carer_name is null or v_caree_name is null then
    raise exception 'names are required' using errcode = '22023';
  end if;
  if length(v_carer_name) > 80 or length(v_caree_name) > 80 or length(v_caree_label) > 80 then
    raise exception 'names must be 80 characters or fewer' using errcode = '22023';
  end if;

  -- The carer
  select id into v_person_id from public.person where auth_user_id = v_uid;
  if v_person_id is null then
    insert into public.person (auth_user_id, display_name)
    values (v_uid, v_carer_name)
    returning id into v_person_id;
  end if;

  -- Their personal workspace (the family)
  select w.id into v_workspace_id
  from public.workspace w
  join public.workspace_member wm on wm.workspace_id = w.id
  where w.type = 'personal' and wm.person_id = v_person_id and wm.role = 'owner'
  order by w.created_at
  limit 1;
  if v_workspace_id is null then
    insert into public.workspace (type, name)
    values ('personal', v_carer_name)
    returning id into v_workspace_id;
    insert into public.workspace_member (workspace_id, person_id, role)
    values (v_workspace_id, v_person_id, 'owner');
  end if;

  -- The caree and their circle
  insert into public.person (display_name) values (v_caree_name) returning id into v_caree_id;

  insert into public.circle (caree_id, owner_workspace_id)
  values (v_caree_id, v_workspace_id)
  returning id into v_circle_id;

  insert into public.circle_member (circle_id, person_id, role, display_label, status) values
    (v_circle_id, v_caree_id, 'caree', v_caree_label, 'active'),
    (v_circle_id, v_person_id, 'family_owner', v_carer_name, 'active');

  insert into public.audit_event (circle_id, workspace_id, actor_id, action, object_type, object_id)
  values (v_circle_id, v_workspace_id, v_person_id, 'create_circle', 'circle', v_circle_id);

  return v_circle_id;
end;
$$;

revoke all on function public.create_circle_for_caree(text, text, text) from public, anon;
grant execute on function public.create_circle_for_caree(text, text, text) to authenticated;
