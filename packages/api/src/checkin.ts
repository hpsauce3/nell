import type { Mood } from "@nell/domain";
import type { NellClient } from "./client.js";

export type CheckinState = "checked_in" | "waiting" | "missed";

export interface CheckinStatus {
  state: CheckinState;
  mood: Mood | null;
  checkedInAt: string | null;
  /** "09:15:00", the circle's check-in window. */
  checkinBy: string;
  timezone: string;
}

export async function getCheckinStatus(
  client: NellClient,
  circleId: string,
): Promise<CheckinStatus | null> {
  const { data, error } = await client.rpc("checkin_status", { p_circle_id: circleId });
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;
  return {
    state: row.state as CheckinState,
    mood: row.mood ?? null,
    checkedInAt: row.checked_in_at ?? null,
    checkinBy: row.checkin_by,
    timezone: row.timezone,
  };
}

export interface CheckIn {
  mood: Mood;
  /** For "Not so good": she said yes to letting the family know. */
  shareLow?: boolean;
  /** The carer-facing raised-item title, from @nell/copy (needed when shareLow). */
  lowTitle?: string;
}

/** On the caree's phone. Returns the check-in id. */
export async function submitCheckIn(client: NellClient, checkIn: CheckIn): Promise<string> {
  const share = checkIn.mood === "low" && !!checkIn.shareLow;
  const { data, error } = await client.rpc("submit_check_in", {
    p_mood: checkIn.mood,
    p_share_low: share,
    ...(share && checkIn.lowTitle ? { p_low_title: checkIn.lowTitle } : {}),
  });
  if (error) throw error;
  return data;
}

/** "09:15:00" → "9:15am" for the status card. */
export function formatCheckinBy(checkinBy: string): string {
  const [h = 0, m = 0] = checkinBy.split(":").map(Number);
  const suffix = h < 12 ? "am" : "pm";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")}${suffix}`;
}

export interface RaisedItem {
  id: string;
  topic: string;
  title: string;
  createdAt: string;
  state: string;
}

/** New raised items for a circle, newest first (RLS: family only). */
export async function getRaisedItems(client: NellClient, circleId: string): Promise<RaisedItem[]> {
  const { data, error } = await client
    .from("raised_item")
    .select("id, topic, title, created_at, state")
    .eq("circle_id", circleId)
    .eq("state", "new")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    topic: r.topic,
    title: r.title,
    createdAt: r.created_at,
    state: r.state,
  }));
}

/** Call onChange when a check-in or raised item changes in this circle. Returns a stop function. */
export function watchCircleToday(
  client: NellClient,
  circleId: string,
  onChange: () => void,
): () => void {
  const filter = `circle_id=eq.${circleId}`;
  const channel = client
    .channel(`circle-today-${circleId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "check_in", filter }, onChange)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "raised_item", filter },
      onChange,
    )
    .subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}
