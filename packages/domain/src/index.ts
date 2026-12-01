// Domain types mirroring the enums in supabase/migrations/0001_init.sql (HANDOFF §6).
// Generated DB types will live alongside these once N-002 lands.

export const WORKSPACE_TYPES = ["personal", "organisation"] as const;
export type WorkspaceType = (typeof WORKSPACE_TYPES)[number];

export const WORKSPACE_ROLES = ["owner", "admin", "coordinator", "care_worker", "member"] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const CIRCLE_ROLES = ["caree", "family_owner", "family", "agency"] as const;
export type CircleRole = (typeof CIRCLE_ROLES)[number];

export const CONSENT_TOPICS = ["unwell", "appointments", "mood", "needs"] as const;
export type ConsentTopic = (typeof CONSENT_TOPICS)[number];

export const CONSENT_LEVELS = ["tell", "ask_first", "private"] as const;
export type ConsentLevel = (typeof CONSENT_LEVELS)[number];

export const TASK_SOURCES = ["routine", "calendar", "carer", "agency", "caree"] as const;
export type TaskSource = (typeof TASK_SOURCES)[number];

export const MOODS = ["good", "okay", "low"] as const;
export type Mood = (typeof MOODS)[number];

export const ESCALATION_STATES = [
  "waiting",
  "nudged",
  "called",
  "circle_alerted",
  "claimed",
  "resolved",
] as const;
export type EscalationState = (typeof ESCALATION_STATES)[number];

export const RAISED_STATES = ["new", "actioned", "dismissed"] as const;
export type RaisedState = (typeof RAISED_STATES)[number];
