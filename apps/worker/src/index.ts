// Worker: timers, escalations, reminders, push, calls, calendar sync (Postgres-backed queue in N-010).
import { ESCALATION_STATES } from "@nell/domain";

export function describe(): string {
  return `nell-worker ready (escalation states: ${ESCALATION_STATES.join(" → ")})`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(describe());
}
