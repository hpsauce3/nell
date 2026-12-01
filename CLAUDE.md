# CLAUDE.md — Nell

Nell is a friendly, voice-first assistant for older people ("carees") and the people who look after them ("carers": family, friends, professional care workers and agencies). Full context lives in `docs/HANDOFF.md` — read it before starting any task.

## Stack (decided)

- Monorepo: pnpm workspaces + Turborepo, TypeScript everywhere (strict).
- `apps/mobile` — ONE React Native app on Expo (latest SDK), with two modes: **caree** and **carer**. Expo Router. EAS Build.
- `apps/web` — Next.js (App Router) for agencies and carers on a laptop.
- `apps/worker` — Node service: timers, escalations, reminders, push, calls, calendar sync. Postgres-backed job queue.
- `services/nell` — Nell voice/AI service (speech in/out, safety check, LLM reply, topic tagging vs consent). Apps never call model vendors directly.
- Backend: Supabase (Postgres + Auth + Realtime + Storage), hosted in **Ireland (eu-west-1) for now**, project ref `enevazxwjdmyiptnqxfl`. London (eu-west-2) is still the target; see `docs/HANDOFF.md` §13. Business rules in SQL functions; access in **row-level security**.
- Shared packages: `packages/domain` (types + rules), `packages/api` (typed client + realtime), `packages/ui` (tokens + components), `packages/copy` (every user-facing and spoken string).

## Commands
- `pnpm i` · `pnpm dev` · `pnpm build` · `pnpm test` · `pnpm lint` · `pnpm typecheck` · `pnpm format`
- `pnpm --filter mobile start` (Expo, Expo Router in `apps/mobile/app/`) · `pnpm --filter web dev`
- Expo deps: `cd apps/mobile && npx expo install <pkg>` (never plain `pnpm add`, so versions match the SDK)
- `supabase start` · `supabase db reset` · `supabase test db` (pgTAP RLS tests) — needs Supabase CLI + Docker
- Shared packages build to `dist/`; `turbo` builds them before dependants typecheck/test.

## Non-negotiables

1. **Access control lives in the database.** Every table has RLS enabled. Every new table or policy ships with pgTAP tests of the form "role X can / cannot see Y". No service-role key in any client.
2. **Consent is data.** Anything Nell shares with a carer is a `raised_item` that references the `consent_setting` version that allowed it, plus an `audit_event`.
3. **Carers never see transcripts.** Conversation content is only reachable by `services/nell`. Carers see raised-item summaries.
4. **Safety alerts are server-driven.** Missed check-ins and "I need help" run in the worker on timers; never rely on an app being open.
5. **Caree UI rules:** body text ≥ 22px (Lexend), headings Bricolage Grotesque, touch targets ≥ 64px for caree mode (≥ 44px carer mode), one job per screen, no passwords, no typing required.
6. **Nell's voice:** warm, short sentences, never claims to be human, never diagnoses or gives treatment advice, points to 111/999 when appropriate. Home-help steps only from manufacturer guidance; never electrics, gas, ladders, heavy lifting.
7. All strings go through `packages/copy`; screen text and spoken text must match.
8. UK data residency: don't add a vendor or region outside UK/EU without flagging it.
   Approved vendors so far: Supabase (Ireland), **Brevo** (EU, France) for auth emails via Supabase custom SMTP — chosen but **not yet active** (waiting on a domain); dev uses Supabase's built-in sender. See `docs/email.md`.

## Access model (N-003)
- Helpers in schema `private` (not exposed by the API): `current_person_id`, `circle_role_of`, `is_circle_member`, `is_family`, `is_family_owner`, `is_assigned_agency_staff`, `is_caree_device`, `can_see_person`, `can_see_workspace`.
- Policies are SELECT-only. All client writes go through SECURITY DEFINER RPC functions that check rules and write `audit_event`.
- A caree device is identified by `app_metadata.caree_device_id` in its JWT (server-set only; never `user_metadata`) and must not be revoked.
- Agency staff need all three: the org is an `active` agency member of the circle, they belong to that org, and they are in `agency_assignment`.
- RLS tests: `supabase/tests/database/rls.test.sql` is an actor × table × circle matrix. Add a column/row there with every new table or role.

## Working style

- Small PRs, one ticket each (IDs in `docs/HANDOFF.md` §11). Write tests with the change.
- Generate DB types after every migration (`supabase gen types typescript`) into `packages/domain`.
- Ask before: adding a new third-party vendor, changing the data model shape, or weakening any RLS policy.
