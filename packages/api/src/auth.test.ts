import { describe, expect, test } from "vitest";
import { createNellClient } from "./client.js";
import { parseAuthCallback } from "./auth.js";

describe("parseAuthCallback", () => {
  test("reads the PKCE code from the app scheme", () => {
    expect(parseAuthCallback("nell://auth/callback?code=abc123")).toEqual({ code: "abc123" });
  });
  test("reads the code from an Expo Go URL", () => {
    expect(parseAuthCallback("exp://192.168.1.5:8081/--/auth/callback?code=xyz")).toEqual({
      code: "xyz",
    });
  });
  test("prefers the human-readable error description in the fragment", () => {
    expect(
      parseAuthCallback(
        "nell://auth/callback#error=access_denied&error_description=Email+link+is+invalid+or+has+expired",
      ),
    ).toEqual({ error: "Email link is invalid or has expired" });
  });
  test("reads an error from the query string", () => {
    expect(parseAuthCallback("nell://auth/callback?error=server_error")).toEqual({
      error: "server_error",
    });
  });
  test("returns nothing for a URL without either", () => {
    expect(parseAuthCallback("nell://auth/callback")).toEqual({});
  });
});

describe("createNellClient", () => {
  test("refuses a secret key", () => {
    expect(() =>
      createNellClient({ url: "https://x.supabase.co", publishableKey: "sb_secret_abc" }),
    ).toThrow(/never be used in a client/);
  });
});
