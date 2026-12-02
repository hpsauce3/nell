-- N-013: "who did what" for the family owner.
--
-- Every public write function already writes an audit_event (create_circle_for_caree,
-- issue_pairing_link, redeem_pairing_link, add_task, tick_task, submit_check_in, claim_escalation,
-- resolve_escalation; the timer and the late-check-in trigger too). Two things were missing:
--   * a "who" for things done on the caree's phone (actor_id was null, the same as the timer), and
--   * a way to read the trail in words.
-- So:
--   * a BEFORE INSERT trigger names the caree as the actor when her paired phone is the caller
--     (and for pair_device, which runs before her session carries the device claim). Anything still
--     without an actor was done by Nell herself (the timer).
--   * circle_activity(circle, before, limit): the trail with labels, newest first. Security invoker,
--     so the existing policy decides: the family owner sees their circle's trail; nobody else does.
--     The free-text `reason` is never returned (it is for operators and can carry mood or outcomes
--     the owner did not otherwise ask to see).
-- No table or column changes.

-- ---------------------------------------------------------------------------
-- The caree is the actor for anything her phone does.
-- ---------------------------------------------------------------------------
create function private.audit_actor_from_device()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.actor_id is null and new.circle_id is not null
     and (private.is_caree_device(new.circle_id) or new.action = 'pair_device') then
    select c.caree_id into new.actor_id from public.circle c where c.id = new.circle_id;
  end if;
  return new;
end;
$$;
revoke all on function private.audit_actor_from_device() from public, anon, authenticated;

create trigger audit_actor_from_device
  before insert on public.audit_event
  for each row execute function private.audit_actor_from_device();

-- Earlier phone actions get their actor too (marked "(caree phone)" in reason, pairings, sharing at
-- check-in, and alerts closed by a late check-in).
update public.audit_event a
   set actor_id = c.caree_id
  from public.circle c
 where c.id = a.circle_id
   and a.actor_id is null
   and (a.action = 'pair_device'
        or (a.action in ('tick_task', 'untick_task', 'check_in') and a.reason like '%(caree phone)%')
        or a.action = 'raise_item'
        or (a.action = 'escalation_resolved' and a.reason = 'late check-in'));

-- ---------------------------------------------------------------------------
-- circle_activity — the owner's "who did what", newest first, a page at a time.
-- ---------------------------------------------------------------------------
create function public.circle_activity(
  p_circle_id uuid,
  p_before timestamptz default null,
  p_limit integer default 50
)
returns table (
  id bigint,
  at timestamptz,
  action text,
  actor_label text,        -- null: Nell did it (the timer)
  by_me boolean,
  by_caree boolean,
  object_label text        -- the task's title for task actions; otherwise null
)
language sql stable security invoker set search_path = ''
as $$
  select
    a.id,
    a.at,
    a.action,
    case when a.actor_id is not null then private.member_label(a.circle_id, a.actor_id) end,
    coalesce(a.actor_id = private.current_person_id(), false),
    coalesce(a.actor_id = c.caree_id, false),
    case when a.object_type = 'task' then t.title end
  from public.audit_event a
  join public.circle c on c.id = a.circle_id
  left join public.task t on a.object_type = 'task' and t.id = a.object_id
  where a.circle_id = p_circle_id
    and (p_before is null or a.at < p_before)
  order by a.at desc, a.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
$$;

revoke all on function public.circle_activity(uuid, timestamptz, integer) from public, anon;
grant execute on function public.circle_activity(uuid, timestamptz, integer) to authenticated;
