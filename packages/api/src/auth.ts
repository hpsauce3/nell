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

/**
 * Tidy a typed or pasted email code: keep digits only ("123 456" → "123456").
 * Returns undefined unless it's 6–10 digits (Supabase's configurable OTP length).
 */
export function normaliseEmailCode(input: string): string | undefined {
  const digits = input.replace(/\D/g, "");
  return digits.length >= 6 && digits.length <= 10 ? digits : undefined;
}

/**
 * Sign in with the code from the email instead of the link (e.g. the email was opened on a laptop).
 * `type: "email"` covers both first sign-up and returning sign-in.
 */
export async function verifyEmailCode(
  client: NellClient,
  email: string,
  code: string,
): Promise<void> {
  const token = normaliseEmailCode(code);
  if (!token) throw new Error("The code should be 6 digits.");
  const { error } = await client.auth.verifyOtp({ email: email.trim(), token, type: "email" });
  if (error) throw error;
}

/** True when Supabase refused to send another email yet (per-request cooldown or hourly cap). */
export function isEmailRateLimited(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const e = error as { status?: unknown; code?: unknown };
  return e.status === 429 || e.code === "over_email_send_rate_limit";
}
