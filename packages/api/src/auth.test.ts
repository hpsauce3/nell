import { describe, expect, test } from "vitest";
import { createNellClient, type NellClient } from "./client.js";
import {
  isEmailRateLimited,
  normaliseEmailCode,
  parseAuthCallback,
  verifyEmailCode,
} from "./auth.js";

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

describe("normaliseEmailCode", () => {
  test("accepts a 6-digit code", () => {
    expect(normaliseEmailCode("123456")).toBe("123456");
  });
  test("strips spaces and dashes from a pasted code", () => {
    expect(normaliseEmailCode(" 123 456 ")).toBe("123456");
    expect(normaliseEmailCode("123-456")).toBe("123456");
  });
  test("rejects too short or too long", () => {
    expect(normaliseEmailCode("12345")).toBeUndefined();
    expect(normaliseEmailCode("12345678901")).toBeUndefined();
  });
  test("rejects letters-only input", () => {
    expect(normaliseEmailCode("abcdef")).toBeUndefined();
  });
});

describe("verifyEmailCode", () => {
  test("sends the tidied code as an email OTP", async () => {
    const calls: unknown[] = [];
    const fake = {
      auth: {
        verifyOtp: async (args: unknown) => {
          calls.push(args);
          return { error: null };
        },
      },
    } as unknown as NellClient;
    await verifyEmailCode(fake, " sarah@example.test ", "123 456");
    expect(calls).toEqual([{ email: "sarah@example.test", token: "123456", type: "email" }]);
  });
  test("refuses a malformed code without calling Supabase", async () => {
    const fake = {
      auth: { verifyOtp: () => Promise.reject(new Error("should not be called")) },
    } as unknown as NellClient;
    await expect(verifyEmailCode(fake, "a@b.co", "12")).rejects.toThrow(/6 digits/);
  });
});

describe("isEmailRateLimited", () => {
  test("recognises Supabase's rate-limit error by code or status", () => {
    expect(isEmailRateLimited({ status: 429, code: "over_email_send_rate_limit" })).toBe(true);
    expect(isEmailRateLimited({ code: "over_email_send_rate_limit" })).toBe(true);
    expect(isEmailRateLimited({ status: 429 })).toBe(true);
  });
  test("ignores other errors", () => {
    expect(isEmailRateLimited({ status: 400, code: "validation_failed" })).toBe(false);
    expect(isEmailRateLimited(new Error("network"))).toBe(false);
    expect(isEmailRateLimited(undefined)).toBe(false);
  });
});
