import type { CircleRole } from "@nell/domain";
import type { NellClient } from "./client.js";

export interface MyCircle {
  circleId: string;
  role: CircleRole;
  /** What the family calls the caree, e.g. "Mum". */
  careeLabel: string;
}

/** Circles the signed-in carer is family in, with the caree's label. RLS does the filtering. */
export async function getMyCircles(client: NellClient): Promise<MyCircle[]> {
  const { data: auth } = await client.auth.getUser();
  if (!auth.user) return [];

  const { data: me, error: meError } = await client
    .from("person")
    .select("id")
    .eq("auth_user_id", auth.user.id)
    .maybeSingle();
  if (meError) throw meError;
  if (!me) return [];

  const { data: mine, error: mineError } = await client
    .from("circle_member")
    .select("circle_id, role")
    .eq("person_id", me.id)
    .eq("status", "active")
    .in("role", ["family_owner", "family"]);
  if (mineError) throw mineError;
  if (!mine.length) return [];

  const { data: carees, error: careeError } = await client
    .from("circle_member")
    .select("circle_id, display_label")
    .in(
      "circle_id",
      mine.map((m) => m.circle_id),
    )
    .eq("role", "caree");
  if (careeError) throw careeError;

  const labels = new Map(carees.map((c) => [c.circle_id, c.display_label ?? ""]));
  return mine.map((m) => ({
    circleId: m.circle_id,
    role: m.role,
    careeLabel: labels.get(m.circle_id) ?? "",
  }));
}

export interface NewCircle {
  carerName: string;
  careeName: string;
  careeLabel: string;
}

/** Calls the create_circle_for_caree RPC; returns the new circle's id. */
export async function createCircleForCaree(client: NellClient, input: NewCircle): Promise<string> {
  const { data, error } = await client.rpc("create_circle_for_caree", {
    p_carer_name: input.carerName,
    p_caree_name: input.careeName,
    p_caree_label: input.careeLabel,
  });
  if (error) throw error;
  return data;
}
