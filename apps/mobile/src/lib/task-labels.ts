// Labels for a task row, shared by the caree's "Your day" and the carer's "Her day".
import type { DayTask } from "@nell/api";
import { caree } from "@nell/copy";
import type { Tone } from "@nell/ui";

export function sourceLabel(t: DayTask): { label: string; tone: Tone } {
  switch (t.source) {
    case "routine":
      return { label: caree.taskSource.routine, tone: "neutral" };
    case "calendar":
      return { label: caree.taskSource.calendar, tone: "info" };
    case "carer":
      return { label: caree.taskSource.carer(t.sourceName ?? ""), tone: "primary" };
    case "agency":
      return { label: caree.taskSource.agency(t.sourceName ?? ""), tone: "agency" };
    case "caree":
      return { label: caree.taskSource.caree, tone: "neutral" };
  }
}

/** "9:00 am", or "Any time today" when there's no time. */
export function timeLabel(iso: string | null, timezone?: string): string {
  if (!iso) return caree.home.anytime;
  return new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    ...(timezone ? { timeZone: timezone } : {}),
  }).format(new Date(iso));
}
