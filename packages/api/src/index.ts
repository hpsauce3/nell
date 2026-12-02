// Typed Supabase client and the calls the apps make. Apps never build queries inline.
export type { CircleRole, ConsentTopic, Mood, TaskSource } from "@nell/domain";
export { createNellClient, type NellClient, type NellClientOptions } from "./client.js";
export {
  parseAuthCallback,
  sendMagicLink,
  exchangeCodeFromUrl,
  normaliseEmailCode,
  verifyEmailCode,
  isEmailRateLimited,
  type AuthCallback,
} from "./auth.js";
export { getMyCircles, createCircleForCaree, type MyCircle, type NewCircle } from "./circles.js";
export {
  normalisePairingCode,
  formatPairingCode,
  isCareeDevice,
  issuePairingLink,
  redeemPairingCode,
  getCareeHome,
  type PairingLink,
  type CareeHome,
} from "./pairing.js";
export {
  getDayTasks,
  tickTask,
  queueTick,
  applyPending,
  flushTicks,
  isPermanentTickError,
  type DayTask,
  type PendingTick,
} from "./day.js";
export {
  WEEKDAYS,
  repeatRule,
  midSentence,
  addTask,
  watchCircleDay,
  type Weekday,
  type Repeat,
  type NewTask,
} from "./tasks.js";
export {
  getCheckinStatus,
  submitCheckIn,
  formatCheckinBy,
  getRaisedItems,
  watchCircleToday,
  claimEscalation,
  resolveEscalation,
  type CheckinState,
  type CheckinStatus,
  type CheckIn,
  type RaisedItem,
} from "./checkin.js";
export { getCircleActivity, groupByDay, ACTIVITY_PAGE, type ActivityItem } from "./activity.js";
export type { Session } from "@supabase/supabase-js";
