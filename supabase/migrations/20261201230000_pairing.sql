-- N-006: pair the caree's phone with her circle, no password.
--
-- Flow
--   1. A family member calls issue_pairing_link(circle) → an 8-character code (shown as a QR code
--      and shared as a link). Only its SHA-256 hash is stored. It is single-use, expires after 24 hours,
--      and issuing a new code cancels any earlier unused one for that circle.
--   2. The caree's phone signs in anonymously (Supabase anonymous sign-in) and calls
--      redeem_pairing_link(code). That creates a caree_device row and writes the device id into the
--      phone's auth user app_metadata (server-side only; users cannot edit app_metadata).
--   3. The phone refreshes its session; its JWT now carries app_metadata.caree_device_id, which the
--      N-003 RLS helpers recognise. Revoking the caree_device row cuts access immediately.
--
-- Data model change approved 1 Dec 2026: new table pairing_link.

create table public.pairing_link (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  code_hash text not null unique,                     -- sha256 hex of the normalised code
  created_by uuid references public.person,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  used_at timestamptz,
  used_device_id uuid references public.caree_device on delete set null
);
create index pairing_link_circle_idx on public.pairing_link (circle_id, created_at desc);

alter table public.pairing_link enable row level security;

-- Family can see their circle's links (to show "waiting for Mum's phone" / "paired"). Nobody else.
create policy "family see their circle's pairing links" on public.pairing_link
  for select to authenticated using (private.is_family(circle_id));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Upper-case and strip anything that isn't a letter or digit ("ab3k-7mqp " → "AB3K7MQP").
create function private.normalise_pairing_code(p_code text)
returns text
language sql immutable set search_path = ''
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create function private.pairing_code_hash(p_code text)
returns text
language sql immutable set search_path = ''
as $$
  select encode(extensions.digest(private.normalise_pairing_code(p_code), 'sha256'), 'hex')
$$;

-- ---------------------------------------------------------------------------
-- issue_pairing_link(circle) → (code, expires_at)
-- ---------------------------------------------------------------------------
create function public.issue_pairing_link(p_circle_id uuid)
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- 32 symbols, no 0/O or 1/I. 256 is a multiple of 32, so byte % 32 is unbiased.
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(8);
  v_code text := '';
  v_person uuid := private.current_person_id();
  v_link public.pairing_link;
begin
  if private.current_device_circle_id() is not null then
    raise exception 'a caree device cannot issue pairing links' using errcode = '42501';
  end if;
  if v_person is null or not private.is_family(p_circle_id) then
    raise exception 'only family in this circle can pair a phone' using errcode = '42501';
  end if;

  for i in 0..7 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;

  -- Cancel any earlier unused code for this circle.
  update public.pairing_link pl
     set expires_at = now()
   where pl.circle_id = p_circle_id and pl.used_at is null and pl.expires_at > now();

  insert into public.pairing_link (circle_id, code_hash, created_by)
  values (p_circle_id, private.pairing_code_hash(v_code), v_person)
  returning * into v_link;

  insert into public.audit_event (circle_id, actor_id, action, object_type, object_id)
  values (p_circle_id, v_person, 'issue_pairing_link', 'pairing_link', v_link.id);

  return query select v_code, v_link.expires_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- redeem_pairing_link(code) → circle id
-- ---------------------------------------------------------------------------
create function public.redeem_pairing_link(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_link public.pairing_link;
  v_device_id uuid;
begin
  if v_uid is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  -- Only a fresh anonymous account (a phone) can become a caree device, never a carer's account.
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is not true then
    raise exception 'pairing needs a fresh phone session' using errcode = '42501';
  end if;
  if (auth.jwt() -> 'app_metadata' ->> 'caree_device_id') is not null
     or exists (select 1 from auth.users u
                where u.id = v_uid and u.raw_app_meta_data ? 'caree_device_id') then
    raise exception 'this phone is already paired' using errcode = '42501';
  end if;

  select * into v_link
  from public.pairing_link pl
  where pl.code_hash = private.pairing_code_hash(p_code)
    and pl.used_at is null
    and pl.expires_at > now()
  for update;
  if v_link.id is null then
    raise exception 'that code is not valid or has expired' using errcode = '22023';
  end if;

  insert into public.caree_device (circle_id, token_hash)
  values (v_link.circle_id, encode(extensions.digest(v_uid::text, 'sha256'), 'hex'))
  returning id into v_device_id;

  update public.pairing_link
     set used_at = now(), used_device_id = v_device_id
   where id = v_link.id;

  update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                             || jsonb_build_object('caree_device_id', v_device_id)
   where id = v_uid;

  -- The actor is the phone itself (no person row), so actor_id stays null.
  insert into public.audit_event (circle_id, actor_id, action, object_type, object_id, reason)
  values (v_link.circle_id, null, 'pair_device', 'caree_device', v_device_id,
          'caree phone redeemed pairing link ' || v_link.id);

  return v_link.circle_id;
end;
$$;

revoke all on function public.issue_pairing_link(uuid) from public, anon;
revoke all on function public.redeem_pairing_link(text) from public, anon;
grant execute on function public.issue_pairing_link(uuid) to authenticated;
grant execute on function public.redeem_pairing_link(text) to authenticated;
revoke all on function private.normalise_pairing_code(text) from public, anon;
revoke all on function private.pairing_code_hash(text) from public, anon;

-- ---------------------------------------------------------------------------
-- create_circle_for_caree: refuse anonymous sessions (a phone that signed in to pair must never
-- become a carer by creating its own circle). Same function as N-005 plus that check.
-- ---------------------------------------------------------------------------
create or replace function public.create_circle_for_caree(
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
  -- N-006: anonymous sessions are caree phones being paired, never carers.
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'sign in with email to set up a circle' using errcode = '42501';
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

