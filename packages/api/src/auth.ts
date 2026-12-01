import type { NellClient } from "./client.js";

export interface AuthCallback {
  code?: string;
  error?: string;
}

/**
 * Read a magic-link callback URL, e.g. `nell://auth/callback?code=…` or
 * `exp://192.168.1.5:8081/--/auth/callback#error=access_denied&error_description=…`.
 * Supabase puts errors in the query or the fragment depending on the flow, so check both.
 */
export function parseAuthCallback(url: string): AuthCallback {
  const params = new URLSearchParams();
  const hashIndex = url.indexOf("#");
  const queryIndex = url.indexOf("?");
  if (queryIndex !== -1) {
    const end = hashIndex > queryIndex ? hashIndex : url.length;
    new URLSearchParams(url.slice(queryIndex + 1, end)).forEach((v, k) => params.set(k, v));
  }
  if (hashIndex !== -1) {
    new URLSearchParams(url.slice(hashIndex + 1)).forEach((v, k) => params.set(k, v));
  }
  const code = params.get("code") ?? undefined;
  const error = params.get("error_description") ?? params.get("error") ?? undefined;
  return { ...(code ? { code } : {}), ...(error ? { error } : {}) };
}

/** Send a magic link. `redirectTo` must be in the project's allowed redirect URLs. */
export async function sendMagicLink(
  client: NellClient,
  email: string,
  redirectTo: string,
): Promise<void> {
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
  });
  if (error) throw error;
}

/** Finish sign-in from the callback URL the magic link opened. */
export async function exchangeCodeFromUrl(client: NellClient, url: string): Promise<void> {
  const { code, error } = parseAuthCallback(url);
  if (error) throw new Error(error);
  if (!code) throw new Error("The sign-in link was missing its code.");
  const { error: exchangeError } = await client.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
}
