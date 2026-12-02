import type { NellClient } from "./client.js";

/** One line of the family owner's "who did what" (N-013). */
export interface ActivityItem {
  id: number;
  at: string;
  action: string;
  /** How the family calls whoever did it; null means Nell did it (the timer). */
  actorLabel: string | null;
  byMe: boolean;
  byCaree: boolean;
  /** The task's title for task actions. */
  objectLabel: string | null;
}

export const ACTIVITY_PAGE = 50;

/**
 * The circle's activity, newest first. Only the family owner gets rows (RLS); everyone else gets [].
 * Pass the oldest `at` you have as `before` for the next page.
 */
export async function getCircleActivity(
  client: NellClient,
  circleId: string,
  before?: string,
  limit = ACTIVITY_PAGE,
): Promise<ActivityItem[]> {
  const { data, error } = await client.rpc("circle_activity", {
    p_circle_id: circleId,
    p_before: before,
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    at: r.at,
    action: r.action,
    actorLabel: r.actor_label ?? null,
    byMe: !!r.by_me,
    byCaree: !!r.by_caree,
    objectLabel: r.object_label ?? null,
  }));
}

/** Group items (already newest first) by the calendar day they happened in `timeZone`. */
export function groupByDay<T extends { at: string }>(
  items: T[],
  timeZone: string,
): { day: string; items: T[] }[] {
  const dayOf = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const groups: { day: string; items: T[] }[] = [];
  for (const item of items) {
    const day = dayOf.format(new Date(item.at));
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  return groups;
}
