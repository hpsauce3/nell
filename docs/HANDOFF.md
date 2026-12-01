# Nell — build handoff

Version 1 · 1 December 2026 · Hand this to Claude Code at the root of a new repo, alongside `CLAUDE.md`.

## 0. Links (source material)
- Design canvas + clickable prototype: https://claude.ai/artifact/NRXHpDaoMrA5q1y4nAgiPt (the "Prototype" frame at the top is the source of truth for flows and screens)
- Technical architecture doc: https://claude.ai/artifact/BNMCYBiJjsZc8Bs1Wy3FPx
- Product brief: claude.ai Project "AI App for Ageing Population" → `claude/product-brief-v1.md`

These links need the owner's claude.ai login; everything needed to build Phase 0 is repeated below.

---

## 1. Product in one paragraph
Nell is two things at once. For the older person (the **caree**, e.g. Margaret, 78, lives alone) it is a calm, voice-first companion on her phone: a daily check-in, her day's tasks, a big "Talk to Nell" button and an "I need help" button. For the people who look after her (**carers**: family like her daughter Sarah, and optionally a care agency like "Brightside Home Care") it is a shared view of how she is, what she needs, and who is following up — so nothing falls through the cracks and nobody piles on. Nell listens in ordinary conversation for things worth raising (pain, appointments, mood, practical needs) and shares them only as far as Margaret has agreed.

## 2. Personas and vocabulary
| Term | Meaning |
| --- | --- |
| Caree | The older person Nell supports. Example: Margaret ("Mum"). |
| Carer | Anyone in the caree's circle: family owner (Sarah), family members (Tom, Leo), agency staff. |
| Circle | One per caree. Everything (tasks, check-ins, alerts, consent) belongs to a circle. |
| Workspace | Personal (a family) or Organisation (an agency). A person can belong to several and switch. |
| Raised item | Something Nell noticed in conversation and shared with carers, within consent. |
| Follow-up | A to-do for carers ("ring Mum after her GP visit"), with an owner. |
| Task | Something on the caree's day ("Put the bins out", tablets, appointments). |

## 3. Navigation model (must stay consistent)
**Caree mode** — ONE home screen, "Your day":
- Check-in card at the top until answered ("I'm feeling good / I'm okay / Not so good"), then a small "You've said hello. Sarah can see." pill.
- Task list; each item shows its source label: *Every day* (routine) · *From your calendar* · *Sarah added this* · *Brightside visit* · *You added this*. Tick-able items have a "Done" button.
- "Call someone" row of photo tiles.
- Fixed bottom bar: **Talk to Nell** · **I need help**.
- Everything else (chat, consent prompts, guided steps) is a side-trip that returns to Your day.

**Carer mode** — Your people (workspace switch above it) → pick a person → four tabs:
- **Today**: status card (checked in / not yet / missed + "I'll call her now"), raised items, still-to-do list.
- **Her day**: the caree's task list with status; "+ Add to Mum's day".
- **Follow-ups**: carer to-dos, each with "Add to her day".
- **Circle**: members and roles, sharing settings, "+ Add a care agency".

**Adding a task** — one form, three entry points: Her day → "+ Add"; a raised item → "Add to her day" (pre-filled); a follow-up → "Add to her day" (pre-filled). The form: what, when (incl. repeat), preview of what Nell will say, toggles (ask her to tick it off · put in her calendar · put in my calendar · tell me if not ticked off).

**Web (agencies)** — sidebar: Today, Clients, Rounds, Team, Follow-ups, Settings. Today = KPI tiles, "Needs attention" cards, clients table (check-in, next visit, care worker, family contact).

## 4. Core flows (the prototype's six, plus home help)
1. **Setup from scratch** — Carer: (1) who you're looking after, (2) what Nell should raise (per topic: Tell me / Ask her first / Keep private; safety always), (3) connect calendar, (4) send to Mum's phone (QR or SMS link). Caree: (1) "Hello, I'm Nell", (2) "What I'll tell Sarah" — read aloud, she approves, (3) "Shall I keep your diary?" — phone calendar permission. Both land on home.
2. **Morning check-in** — caree taps or says mood → carer Today updates live. "Not so good" creates a raised item.
3. **Carer adds a task** — see §3. Appears live on caree's Your day + her phone calendar; Nell reminds by voice at the time; Done syncs back.
4. **Nell raises something** — caree chats; topic tagged; if consent = Ask first, Nell asks "Shall I let Sarah know?"; yes → raised item on carer Today → call / add to her day / make a follow-up.
5. **Missed check-in** — escalation state machine (§7). One carer claims ("I'll call her now"); others see it's claimed; a late check-in resolves it.
6. **Agency joins** — Circle → Add a care agency → caree hears what they will / won't see → yes → agency's assigned staff gain scoped access; agency visits appear in her day.
7. **Home help** (later phase) — e.g. washing machine won't drain: camera reads the error, manufacturer steps one at a time, stop after two failures or anything unsafe, hand off to carer as a *Things she needs* raised item with what was tried.

## 5. Architecture (summary)
```
 Caree app ──voice WS──▶ Nell service ──▶ speech + LLM vendors (zero retention, UK/EU)
     │                        │
     ├──── data + realtime ───┼──────────▶ Postgres (RLS) · Auth · Realtime · Storage   [London]
 Carer app ─┘                 │                ▲
 Web app ─────────────────────┘                │
                                         Worker service ──▶ push (APNs/FCM) · telephony · cloud calendars
```
- One mobile app, two modes; mode chosen at pairing. Caree mode can only be exited with a carer's approval.
- Carees authenticate with a long-lived, revocable **device token** issued at pairing (no password). Carers: magic link, Apple, Google. Agencies: email, SSO later.
- Writes with rules go through SQL functions (RPC); reads via RLS-protected tables + realtime.
- Worker reads a Postgres-backed queue (e.g. pg-boss or Supabase Queues) so jobs survive restarts.
- Push: Expo push for v1; iOS Critical Alerts entitlement for help alerts (apply early); Android high-priority channel.
- Calendars: caree and carer use on-device calendars via `expo-calendar` (Nell writes to a dedicated "Nell" calendar; reads only calendars the caree allows). ICS feed for desktop; Google/Microsoft later. Mirrored events carry the task id to avoid loops.

## 6. Data model — draft migration
Starting point for `supabase/migrations/0001_init.sql`. Adjust names freely; keep the shape.

```sql
-- enums
create type workspace_type as enum ('personal','organisation');
create type workspace_role as enum ('owner','admin','coordinator','care_worker','member');
create type circle_role   as enum ('caree','family_owner','family','agency');
create type consent_topic as enum ('unwell','appointments','mood','needs');
create type consent_level as enum ('tell','ask_first','private');
create type task_source   as enum ('routine','calendar','carer','agency','caree');
create type mood          as enum ('good','okay','low');
create type escalation_state as enum ('waiting','nudged','called','circle_alerted','claimed','resolved');
create type raised_state  as enum ('new','actioned','dismissed');

create table person (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id),   -- null for carees using device tokens
  display_name text not null,
  phone text, photo_path text,
  created_at timestamptz default now()
);

create table workspace (
  id uuid primary key default gen_random_uuid(),
  type workspace_type not null, name text not null,
  created_at timestamptz default now()
);
create table workspace_member (
  workspace_id uuid references workspace on delete cascade,
  person_id uuid references person on delete cascade,
  role workspace_role not null,
  primary key (workspace_id, person_id)
);

create table circle (
  id uuid primary key default gen_random_uuid(),
  caree_id uuid not null references person,
  owner_workspace_id uuid not null references workspace,
  checkin_by time not null default '09:15',
  timezone text not null default 'Europe/London',
  created_at timestamptz default now()
);
create table circle_member (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circle on delete cascade,
  person_id uuid references person,              -- individual member
  organisation_id uuid references workspace,     -- or an agency as a whole
  role circle_role not null,
  display_label text,                            -- what the caree calls them: 'Sarah', 'Mum'
  status text not null default 'active',         -- 'pending' until the caree agrees (agencies)
  check (person_id is not null or organisation_id is not null)
);
create table agency_assignment (                 -- which agency staff see which circle
  circle_id uuid references circle on delete cascade,
  person_id uuid references person,
  primary key (circle_id, person_id)
);

create table caree_device (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circle on delete cascade,
  token_hash text not null, push_token text,
  created_at timestamptz default now(), revoked_at timestamptz
);

create table consent_setting (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circle on delete cascade,
  topic consent_topic not null, level consent_level not null,
  version int not null default 1,
  proposed_by uuid references person, approved_by_caree_at timestamptz,
  unique (circle_id, topic, version)
);

create table task (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circle on delete cascade,
  title text not null, due_at timestamptz, repeat_rule text,   -- RFC 5545 RRULE
  source task_source not null, created_by uuid references person,
  ask_to_tick boolean default true, notify_if_missed boolean default true,
  spoken_reminder text,                                     -- "Margaret, it's bin night…"
  done_at timestamptz, external_event_id text,
  created_at timestamptz default now()
);

create table check_in (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circle on delete cascade,
  day date not null, mood mood not null, method text not null,   -- 'tap' | 'voice' | 'call'
  at timestamptz default now(), unique (circle_id, day)
);

create table escalation (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circle on delete cascade,
  kind text not null,                        -- 'missed_checkin' | 'help'
  state escalation_state not null default 'waiting',
  claimed_by uuid references person, outcome text,
  started_at timestamptz default now(), resolved_at timestamptz
);

create table raised_item (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circle on delete cascade,
  topic consent_topic not null,
  consent_setting_id uuid not null references consent_setting,  -- why it was shared
  title text not null, detail text, suggested_task text,
  state raised_state not null default 'new', feedback text,
  created_at timestamptz default now()
);

create table follow_up (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circle on delete cascade,
  text text not null, owner_id uuid references person, due date,
  raised_item_id uuid references raised_item, done_at timestamptz
);

create table conversation (                   -- service-only; never exposed to carers
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circle on delete cascade,
  started_at timestamptz default now(), summary text,
  transcript jsonb, delete_transcript_after timestamptz
);

create table audit_event (
  id bigint generated always as identity primary key,
  circle_id uuid references circle, workspace_id uuid references workspace,
  actor_id uuid references person, action text not null, object_type text, object_id uuid,
  reason text, at timestamptz default now()
);
```

### RLS rules to implement (each with pgTAP tests)
- Helper SQL functions: `is_circle_member(circle_id)`, `circle_role_of(circle_id)`, `is_assigned_agency_staff(circle_id)`, `is_caree_device(circle_id)`.
- Family members: read all circle rows except `conversation`; raised items only where consent allows (they always can for `tell`/`ask_first` once created).
- Agency staff: only circles in `agency_assignment`; only `check_in`, today's `task`s, their own agency's tasks, `escalation` of kind `help` and `missed_checkin`; **no** `raised_item` unless a future consent topic grants it; never `conversation`.
- Caree device: own circle's tasks, check-ins, contacts; can insert check-ins and tick tasks.
- `conversation`: no client access at all (service role only).
- `audit_event`: insert via functions only; family owner reads own circle; org admins read their own org's actions.

### SQL functions (RPC) for writes with rules
`create_circle_for_caree`, `issue_pairing_link`, `redeem_pairing_link`, `add_task`, `tick_task`, `submit_check_in`, `claim_escalation`, `resolve_escalation`, `approve_consent`, `invite_agency`, `accept_agency`, `raise_item` (service-only), `make_follow_up`.

## 7. Escalation state machine (missed check-in)
`waiting` → (check-in window passes, e.g. 9:15) `nudged` [push + Nell speaks, ~9:30] → (+15 min) `called` [automated call, ~9:45] → (+15 min, no answer) `circle_alerted` [push to all members; Critical Alert for `help` kind] → (a carer taps) `claimed` [others see who] → `resolved` [check-in arrives, or claimer records outcome].
A check-in at any point moves it to `resolved`. "I need help" starts at `circle_alerted` immediately. Timings are configurable per circle.

## 8. Nell service — contract
- `WS /v1/talk` — caree device streams audio; receives captions, reply audio, and UI events (`ask_share`, `show_steps`, `start_call`).
- Pipeline per turn: STT → **safety classifier first** (fall, chest pain, can't get up, self-harm → help escalation) → LLM reply with persona + today's tasks + short memory → TTS.
- After a conversation: topic tagging against `consent_setting` → `tell` creates `raised_item`; `ask_first` requires the in-conversation yes; `private` nothing.
- Tools the LLM may call (permission-checked server-side): `list_tasks`, `tick_task`, `add_task (source=caree)`, `start_call(member)`, `appliance_help(model, symptom)` (later).
- Raw audio never stored. Transcripts deleted after `delete_transcript_after` (default 7 days); summaries kept.
- Vendors: zero retention, no training, UK/EU processing; evaluate on recorded older-voice samples before choosing.

## 9. Design tokens (from the prototype)
| Token | Value |
| --- | --- |
| Font body | Lexend 400/600/700 |
| Font headings | Bricolage Grotesque 600/700, letter-spacing −0.01em |
| Ground | #FBF7F0 |
| Ink / muted | #1F2A2E / #4A5558 |
| Primary (teal) / hover | #0E6B5C / #09493F |
| Primary tint | #E3F1EE |
| Warm surface / borders | #EFE7DA / #E6DDCF, #D8CDBC |
| Alert (help, missed) | #B4430E, text #9A3A0C, tint #FFF4EC |
| Info (raised items, calendar) | #2F5D8A, tint #EAF0F7 |
| Agency accent | #6B4E8A |
| Radius | cards 18–22px, buttons 16–22px, pills 999px |
| Caree type | body ≥ 22px, headings 28–34px, buttons 22–26px, targets ≥ 64px |
| Carer type | body 15–17px, headings 22–28px, targets ≥ 44px |

## 10. Copy and voice rules
- Nell is "she", friendly, plain words, sentences under ~15 words for the caree.
- Always name who did what: "Sarah added this", "Sarah can see".
- Never alarming: "Mum hasn't said hello this morning", not "ALERT: no response".
- Never diagnose; "If it gets worse, call 111 — or 999 in an emergency."

## 11. Phase 0 backlog (weeks 1–6) — acceptance criteria
| ID | Ticket | Done when |
| --- | --- | --- |
| N-001 | Monorepo scaffold (pnpm, Turborepo, TS strict, ESLint, Prettier) with `apps/mobile`, `apps/web`, `apps/worker`, `services/nell`, `packages/*` | `pnpm build`, `pnpm lint`, `pnpm typecheck` pass in CI |
| N-002 | Supabase local + London dev project; migration 0001 from §6 | `supabase db reset` applies cleanly; types generated into `packages/domain` |
| N-003 | RLS policies + pgTAP tests for family, agency staff, caree device, anonymous | ≥ 1 allow and ≥ 1 deny test per table per role; all pass in CI |
| N-004 | `packages/ui` tokens (§9) for RN and web; Lexend + Bricolage loaded | Storybook/preview shows buttons, cards, task row in caree and carer sizes |
| N-005 | Carer sign-up (magic link + Apple + Google) and "Who are you looking after?" → `create_circle_for_caree` | New carer ends on an empty Today for "Mum" |
| N-006 | Pairing: `issue_pairing_link` (QR + SMS deep link), `redeem_pairing_link` puts the app in caree mode with a device token | Fresh install on a second phone opens straight into Margaret's Your day, no password |
| N-007 | Caree Your day (tasks, source labels, Done), offline cache of today | Ticking offline syncs on reconnect |
| N-008 | Carer Her day + Add-task form (3 entry points share one form) | Task added on carer phone appears on caree phone in < 3 s via realtime; Done shows on carer |
| N-009 | Check-in card (tap) + `submit_check_in`; carer Today status card | Carer Today updates live; "Not so good" creates a raised item |
| N-010 | Worker + queue; escalation state machine (§7) with push (no telephony yet) | Simulated missed window walks states; "I'll call her" claims; late check-in resolves |
| N-011 | Push setup (Expo push, APNs, FCM); register device tokens | Pushes arrive on TestFlight + Play internal builds |
| N-012 | EAS build profiles (dev, preview, prod); TestFlight + Play internal track | Both apps installable by testers |
| N-013 | Audit events on every write function | Family owner can list who did what in their circle |

**Gate to Phase 1:** N-006, N-008 and N-010 demonstrated on two real phones; RLS suite green.

## 12. Later phases (for context)
- **Phase 1 — Family MVP (wks 7–16):** caree onboarding screens (hello, what I'll tell Sarah, diary), sharing settings UI, phone calendar sync, I need help + Critical Alerts, follow-ups, Your people (several carees). Gate: closed beta with 20 families.
- **Phase 2 — Nell's voice (wks 17–26):** Nell service, vendor evaluation, consent tagging and raised items, automated calls (UK telephony), weekly summary. Gate: DPIA + safety review.
- **Phase 3 — Business tier (wks 27–38):** Next.js agency dashboard, organisation workspaces and roles, agency consent flow, care-worker rounds, Cyber Essentials, DSPT. Gate: first agency pilot.
- **Later:** home help (appliance profiles, guided steps, camera), Google/Microsoft calendars, care-management integrations, SSO.

## 13. Open decisions
- Phone vs tablet vs smart speaker for carees (architecture supports all; test with users).
- Transcript retention (default 7 days).
- Proxy consent when the caree lacks capacity (family owner vs LPA holder vs agency) — needs legal advice.
- Managed Supabase vs self-run Postgres on AWS London for large council deals (keep migrations portable).
- Name check: trademark and app-store availability for "Nell".
- Email: Brevo (EU) chosen 1 Dec 2026 for sign-in emails through Supabase custom SMTP, replacing Supabase's built-in sender (dev only, ~2 emails/hour). Needs a domain Nell owns; setup in `docs/email.md`.
- Hosting region: the dev Supabase project is in Ireland (eu-west-1), chosen 1 Dec 2026 for now. Supabase can't change a project's region, so moving to London means a new project and a data migration. Decide before real carees' data goes in.
