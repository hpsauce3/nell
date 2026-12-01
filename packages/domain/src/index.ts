// Domain types. Database shapes come from the generated `database.types.ts`
// (`supabase gen types typescript` after every migration), so the DB is the single source of truth.
import { Constants, type Enums } from "./database.types.js";

export type {
  Database,
  Json,
  Tables,
  TablesInsert,
  TablesUpdate,
  Enums,
} from "./database.types.js";
export { Constants } from "./database.types.js";

const E = Constants.public.Enums;

export const WORKSPACE_TYPES = E.workspace_type;
export type WorkspaceType = Enums<"workspace_type">;

export const WORKSPACE_ROLES = E.workspace_role;
export type WorkspaceRole = Enums<"workspace_role">;

export const CIRCLE_ROLES = E.circle_role;
export type CircleRole = Enums<"circle_role">;

export const CONSENT_TOPICS = E.consent_topic;
export type ConsentTopic = Enums<"consent_topic">;

export const CONSENT_LEVELS = E.consent_level;
export type ConsentLevel = Enums<"consent_level">;

export const TASK_SOURCES = E.task_source;
export type TaskSource = Enums<"task_source">;

export const MOODS = E.mood;
export type Mood = Enums<"mood">;

export const ESCALATION_STATES = E.escalation_state;
export type EscalationState = Enums<"escalation_state">;

export const RAISED_STATES = E.raised_state;
export type RaisedState = Enums<"raised_state">;
