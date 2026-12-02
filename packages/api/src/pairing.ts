import type { Session } from "@supabase/supabase-js";
import type { NellClient } from "./client.js";

/** Codes use 32 symbols without look-alikes (no 0/O, 1/I), matching the database. */
const PAIRING_ALPHABET = /^[A-HJ-NP-Z2-9]{8}$/;

/** "ab3k-7mqp " → "AB3K7MQP"; undefined unless it's a well-formed 8-character code. */
export function normalisePairingCode(input: string): string | undefined {
  const code = input.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return PAIRING_ALPHABET.test(code) ? code : undefined;
}

/** "AB3K7MQP" → "AB3K-7MQP", easier to read aloud or copy. */
export function formatPairingCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

/** True when this session belongs to a paired caree phone (server-set app_metadata). */
export function isCareeDevice(session: Session | null | undefined): boolean {
  return typeof session?.user.app_metadata?.caree_device_id === "string";
}

export interface PairingLink {
  code: string;
  expiresAt: string;
}

/** Family only: a fresh single-use code for the circle (cancels any earlier unused one). */
export async function issuePairingLink(client: NellClient, circleId: string): Promise<PairingLink> {
  const { data, error } = await client.rpc("issue_pairing_link", { p_circle_id: circleId });
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error("No pairing code was returned.");
  return { code: row.code, expiresAt: row.expires_at };
}

/**
 * On the caree's phone: sign in anonymously if needed, redeem the code, then refresh the session so
 * the JWT carries app_metadata.caree_device_id (which RLS uses). Returns the circle id.
 */
export async function redeemPairingCode(client: NellClient, input: string): Promise<string> {
  const code = normalisePairingCode(input);
  if (!code) throw new Error("That doesn't look like a pairing code.");

  const { data: current } = await client.auth.getSession();
  if (!current.session) {
    const { error } = await client.auth.signInAnonymously();
    if (error) throw error;
  }

  const { data: circleId, error } = await client.rpc("redeem_pairing_link", { p_code: code });
  if (error) throw error;

  const { error: refreshError } = await client.auth.refreshSession();
  if (refreshError) throw refreshError;
  return circleId;
}

export interface CareeHome {
  circleId: string;
  /** What the family calls her, e.g. "Mum". */
  careeLabel: string;
  /** Her own name, e.g. "Margaret", for greeting her. */
  careeName: string;
  /** The circle's timezone, e.g. "Europe/London", for working out "today". */
  timezone: string;
  /** What she calls her main carer (the family owner), e.g. "Sarah", for "Sarah can see". */
  carerLabel: string;
}

/** On a paired phone: its circle and the caree's names (RLS limits it to that one circle). */
export async function getCareeHome(client: NellClient): Promise<CareeHome | null> {
  const { data, error } = await client
    .from("circle_member")
    .select(
      "circle_id, display_label, person:person_id ( display_name ), circle:circle_id ( timezone )",
    )
    .eq("role", "caree")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { data: owner } = await client
    .from("circle_member")
    .select("display_label")
    .eq("circle_id", data.circle_id)
    .eq("role", "family_owner")
    .limit(1)
    .maybeSingle();
  const person = data.person as { display_name: string } | null;
  const circle = data.circle as { timezone: string } | null;
  return {
    circleId: data.circle_id,
    careeLabel: data.display_label ?? person?.display_name ?? "",
    careeName: person?.display_name ?? data.display_label ?? "",
    timezone: circle?.timezone ?? "Europe/London",
    carerLabel: owner?.display_label ?? "",
  };
}
