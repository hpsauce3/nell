import type { NellClient } from "./client.js";

export const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export type Repeat = { kind: "once" } | { kind: "daily" } | { kind: "weekly"; days: Weekday[] };

/** The repeat rule add_task / day_tasks understand (an RFC 5545 subset), or null for "just once". */
export function repeatRule(repeat: Repeat): string | null {
  switch (repeat.kind) {
    case "once":
      return null;
    case "daily":
      return "FREQ=DAILY";
    case "weekly": {
      const days = WEEKDAYS.filter((d) => repeat.days.includes(d));
      return days.length ? `FREQ=WEEKLY;BYDAY=${days.join(",")}` : "FREQ=WEEKLY";
    }
  }
}

/** Lower-case the first letter so a title reads naturally mid-sentence ("Put the bins out" → "put the bins out"). */
export function midSentence(title: string): string {
  const t = title.trim();
  return t ? t[0]!.toLowerCase() + t.slice(1) : t;
}

export interface NewTask {
  circleId: string;
  title: string;
  /** ISO timestamp of the (first) time, or null for "any time". */
  dueAt: string | null;
  repeat: Repeat;
  askToTick: boolean;
  notifyIfMissed: boolean;
  /** Exactly what Nell will say (also shown on screen as the preview). */
  spokenReminder: string;
}

export async function addTask(client: NellClient, task: NewTask): Promise<string> {
  const rule = repeatRule(task.repeat);
  const { data, error } = await client.rpc("add_task", {
    p_circle_id: task.circleId,
    p_title: task.title,
    ...(task.dueAt ? { p_due_at: task.dueAt } : {}),
    ...(rule ? { p_repeat_rule: rule } : {}),
    p_ask_to_tick: task.askToTick,
    p_notify_if_missed: task.notifyIfMissed,
    p_spoken_reminder: task.spokenReminder,
  });
  if (error) throw error;
  return data;
}

/**
 * Call onChange whenever a task or a tick changes in this circle (Supabase Realtime; RLS decides what
 * this user may hear about). Returns a function that stops listening.
 */
export function watchCircleDay(
  client: NellClient,
  circleId: string,
  onChange: () => void,
): () => void {
  const filter = `circle_id=eq.${circleId}`;
  const channel = client
    .channel(`circle-day-${circleId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "task", filter }, onChange)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "task_completion", filter },
      onChange,
    )
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}
