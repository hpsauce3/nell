import type { TaskSource } from "@nell/domain";
import type { NellClient } from "./client.js";

/** One item on the caree's day, as the app shows it. */
export interface DayTask {
  taskId: string;
  title: string;
  /** This day's occurrence time (ISO), or null for "anytime". */
  dueAt: string | null;
  source: TaskSource;
  /** "Sarah" for a carer task, "Brightside" for an agency one; null otherwise. */
  sourceName: string | null;
  askToTick: boolean;
  repeats: boolean;
  done: boolean;
}

/** A tick made on the phone that hasn't reached the server yet. */
export interface PendingTick {
  taskId: string;
  /** Circle-local day (YYYY-MM-DD) the tick counts for. */
  day: string;
  done: boolean;
}

/** The caree's list for a day (defaults to today in the circle's timezone). */
export async function getDayTasks(
  client: NellClient,
  circleId: string,
  day?: string,
): Promise<DayTask[]> {
  const { data, error } = await client.rpc("day_tasks", {
    p_circle_id: circleId,
    ...(day ? { p_day: day } : {}),
  });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    taskId: r.task_id,
    title: r.title,
    dueAt: r.due_at ?? null,
    source: r.source,
    sourceName: r.source_name ?? null,
    askToTick: r.ask_to_tick,
    repeats: r.repeats,
    done: r.done,
  }));
}

export async function tickTask(client: NellClient, tick: PendingTick): Promise<void> {
  const { error } = await client.rpc("tick_task", {
    p_task_id: tick.taskId,
    p_done: tick.done,
    p_day: tick.day,
  });
  if (error) throw error;
}

/** Add a tick to the queue. The latest action for the same task and day wins (tick then untick = untick). */
export function queueTick(queue: readonly PendingTick[], tick: PendingTick): PendingTick[] {
  return [...queue.filter((q) => !(q.taskId === tick.taskId && q.day === tick.day)), tick];
}

/** Show queued ticks on the list straight away, before they reach the server. */
export function applyPending(
  tasks: readonly DayTask[],
  queue: readonly PendingTick[],
  day: string,
): DayTask[] {
  const byTask = new Map(queue.filter((q) => q.day === day).map((q) => [q.taskId, q.done]));
  return tasks.map((t) => (byTask.has(t.taskId) ? { ...t, done: byTask.get(t.taskId)! } : t));
}

/**
 * The server said no for good (not allowed, wrong day, too old). Retrying won't help, so drop it.
 * Anything else (no signal, timeouts, 5xx) is kept for the next try.
 */
export function isPermanentTickError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = (error as { code?: unknown }).code;
  return code === "22023" || code === "42501";
}

/**
 * Send queued ticks in order. Stops at the first temporary failure so order is kept.
 * Returns what's left to send.
 */
export async function flushTicks(
  client: NellClient,
  queue: readonly PendingTick[],
): Promise<PendingTick[]> {
  const remaining = [...queue];
  while (remaining.length) {
    const next = remaining[0]!;
    try {
      await tickTask(client, next);
      remaining.shift();
    } catch (e) {
      if (isPermanentTickError(e)) {
        remaining.shift();
        continue;
      }
      break;
    }
  }
  return remaining;
}
