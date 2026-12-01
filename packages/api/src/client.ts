import { createClient, type SupabaseClient, type SupportedStorage } from "@supabase/supabase-js";
import type { Database } from "@nell/domain";

export type NellClient = SupabaseClient<Database>;

export interface NellClientOptions {
  url: string;
  /** Publishable (anon) key only. Never a service-role key in a client (CLAUDE.md non-negotiable 1). */
  publishableKey: string;
  /** Where the session is kept: AsyncStorage on mobile, localStorage/cookies on web. */
  storage?: SupportedStorage;
}

export function createNellClient({ url, publishableKey, storage }: NellClientOptions): NellClient {
  if (publishableKey.startsWith("sb_secret_")) {
    throw new Error("A secret key must never be used in a client app.");
  }
  return createClient<Database>(url, publishableKey, {
    auth: {
      flowType: "pkce",
      storage,
      persistSession: true,
      autoRefreshToken: true,
      // Apps hand the callback URL to exchangeCodeFromUrl themselves.
      detectSessionInUrl: false,
    },
  });
}
