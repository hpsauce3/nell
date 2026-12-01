-- init: Nell's core data model (docs/HANDOFF.md §6). Applied to the dev project as version 20261201173145.
--
-- RLS is enabled on every table here with NO policies, so clients (anon, authenticated)
-- can read and write nothing until N-003 adds policies with pgTAP tests. Only the
-- service role, which bypasses RLS, can touch these tables in the meantime.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.workspace_type as enum ('personal', 'organisation');
create type public.workspace_role as enum ('owner', 'admin', 'coordinator', 'care_worker', 'member');
create type public.circle_role as enum ('caree', 'family_owner', 'family', 'agency');
create type public.consent_topic as enum ('unwell', 'appointments', 'mood', 'needs');
create type public.consent_level as enum ('tell', 'ask_first', 'private');
create type public.task_source as enum ('routine', 'calendar', 'carer', 'agency', 'caree');
create type public.mood as enum ('good', 'okay', 'low');
create type public.escalation_state as enum (
  'waiting', 'nudged', 'called', 'circle_alerted', 'claimed', 'resolved'
);
create type public.raised_state as enum ('new', 'actioned', 'dismissed');

-- ---------------------------------------------------------------------------
-- People and workspaces
-- ---------------------------------------------------------------------------
create table public.person (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null, -- null for carees on device tokens
  display_name text not null,
  phone text,
  photo_path text,
  created_at timestamptz not null default now()
);

create table public.workspace (
  id uuid primary key default gen_random_uuid(),
  type public.workspace_type not null,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.workspace_member (
  workspace_id uuid not null references public.workspace on delete cascade,
  person_id uuid not null references public.person on delete cascade,
  role public.workspace_role not null,
  primary key (workspace_id, person_id)
);
create index workspace_member_person_idx on public.workspace_member (person_id);

-- ---------------------------------------------------------------------------
-- Circles (one per caree)
-- ---------------------------------------------------------------------------
create table public.circle (
  id uuid primary key default gen_random_uuid(),
  caree_id uuid not null references public.person,
  owner_workspace_id uuid not null references public.workspace,
  checkin_by time not null default '09:15',
  timezone text not null default 'Europe/London',
  created_at timestamptz not null default now()
);
create index circle_caree_idx on public.circle (caree_id);
create index circle_owner_workspace_idx on public.circle (owner_workspace_id);

create table public.circle_member (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  person_id uuid references public.person,             -- an individual member
  organisation_id uuid references public.workspace,    -- or an agency as a whole
  role public.circle_role not null,
  display_label text,                                  -- what the caree calls them: 'Sarah', 'Mum'
  status text not null default 'active' check (status in ('pending', 'active', 'removed')),
  check (person_id is not null or organisation_id is not null)
);
create index circle_member_circle_idx on public.circle_member (circle_id);
create index circle_member_person_idx on public.circle_member (person_id);
create index circle_member_organisation_idx on public.circle_member (organisation_id);

create table public.agency_assignment (                -- which agency staff see which circle
  circle_id uuid not null references public.circle on delete cascade,
  person_id uuid not null references public.person on delete cascade,
  primary key (circle_id, person_id)
);
create index agency_assignment_person_idx on public.agency_assignment (person_id);

create table public.caree_device (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  token_hash text not null unique,
  push_token text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index caree_device_circle_idx on public.caree_device (circle_id);

-- ---------------------------------------------------------------------------
-- Consent
-- ---------------------------------------------------------------------------
create table public.consent_setting (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  topic public.consent_topic not null,
  level public.consent_level not null,
  version int not null default 1,
  proposed_by uuid references public.person,
  approved_by_caree_at timestamptz,
  unique (circle_id, topic, version)
);

-- ---------------------------------------------------------------------------
-- The caree's day
-- ---------------------------------------------------------------------------
create table public.task (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  title text not null,
  due_at timestamptz,
  repeat_rule text,                                    -- RFC 5545 RRULE
  source public.task_source not null,
  created_by uuid references public.person,
  ask_to_tick boolean not null default true,
  notify_if_missed boolean not null default true,
  spoken_reminder text,                                -- "Margaret, it's bin night…"
  done_at timestamptz,
  external_event_id text,
  created_at timestamptz not null default now()
);
create index task_circle_due_idx on public.task (circle_id, due_at);

create table public.check_in (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  day date not null,
  mood public.mood not null,
  method text not null check (method in ('tap', 'voice', 'call')),
  at timestamptz not null default now(),
  unique (circle_id, day)
);

create table public.escalation (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  kind text not null check (kind in ('missed_checkin', 'help')),
  state public.escalation_state not null default 'waiting',
  claimed_by uuid references public.person,
  outcome text,
  started_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index escalation_circle_state_idx on public.escalation (circle_id, state);

-- ---------------------------------------------------------------------------
-- What Nell raises, and carers' follow-ups
-- ---------------------------------------------------------------------------
create table public.raised_item (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  topic public.consent_topic not null,
  consent_setting_id uuid not null references public.consent_setting,  -- why it was shared
  title text not null,
  detail text,
  suggested_task text,
  state public.raised_state not null default 'new',
  feedback text,
  created_at timestamptz not null default now()
);
create index raised_item_circle_idx on public.raised_item (circle_id, created_at desc);
create index raised_item_consent_idx on public.raised_item (consent_setting_id);

create table public.follow_up (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  text text not null,
  owner_id uuid references public.person,
  due date,
  raised_item_id uuid references public.raised_item,
  done_at timestamptz
);
create index follow_up_circle_idx on public.follow_up (circle_id);

-- ---------------------------------------------------------------------------
-- Conversations: service-only, never exposed to carers (CLAUDE.md non-negotiable 3)
-- ---------------------------------------------------------------------------
create table public.conversation (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circle on delete cascade,
  started_at timestamptz not null default now(),
  summary text,
  transcript jsonb,
  delete_transcript_after timestamptz not null default (now() + interval '7 days')
);
create index conversation_circle_idx on public.conversation (circle_id);
-- Belt and braces on top of RLS: clients get no table privileges at all.
revoke all on public.conversation from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------------
create table public.audit_event (
  id bigint generated always as identity primary key,
  circle_id uuid references public.circle,
  workspace_id uuid references public.workspace,
  actor_id uuid references public.person,
  action text not null,
  object_type text,
  object_id uuid,
  reason text,
  at timestamptz not null default now()
);
create index audit_event_circle_idx on public.audit_event (circle_id, at desc);
create index audit_event_workspace_idx on public.audit_event (workspace_id, at desc);

-- ---------------------------------------------------------------------------
-- Row-level security on everything; policies arrive in N-003.
-- ---------------------------------------------------------------------------
alter table public.person            enable row level security;
alter table public.workspace         enable row level security;
alter table public.workspace_member  enable row level security;
alter table public.circle            enable row level security;
alter table public.circle_member     enable row level security;
alter table public.agency_assignment enable row level security;
alter table public.caree_device      enable row level security;
alter table public.consent_setting   enable row level security;
alter table public.task              enable row level security;
alter table public.check_in          enable row level security;
alter table public.escalation        enable row level security;
alter table public.raised_item       enable row level security;
alter table public.follow_up         enable row level security;
alter table public.conversation      enable row level security;
alter table public.audit_event       enable row level security;
