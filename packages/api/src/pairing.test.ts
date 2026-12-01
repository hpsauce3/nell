import type { Session } from "@supabase/supabase-js";
import { describe, expect, test } from "vitest";
import type { NellClient } from "./client.js";
import {
  formatPairingCode,
  isCareeDevice,
  normalisePairingCode,
  redeemPairingCode,
} from "./pairing.js";

describe("normalisePairingCode", () => {
  test("accepts a clean code", () => {
    expect(normalisePairingCode("AB3K7MQP")).toBe("AB3K7MQP");
  });
  test("tidies lower case, dashes and spaces", () => {
    expect(normalisePairingCode(" ab3k-7mqp ")).toBe("AB3K7MQP");
  });
  test("rejects look-alike characters the database never issues", () => {
    expect(normalisePairingCode("AB3K7MQ0")).toBeUndefined(); // zero
    expect(normalisePairingCode("AB3K7MQI")).toBeUndefined(); // I
  });
  test("rejects the wrong length", () => {
    expect(normalisePairingCode("AB3K")).toBeUndefined();
  });
});

test("formatPairingCode splits into two groups of four", () => {
  expect(formatPairingCode("AB3K7MQP")).toBe("AB3K-7MQP");
});

describe("isCareeDevice", () => {
  const session = (app_metadata: Record<string, unknown>) =>
    ({ user: { app_metadata } }) as unknown as Session;
  test("true when app_metadata has a device id", () => {
    expect(
      isCareeDevice(session({ caree_device_id: "40000000-0000-0000-0000-000000000001" })),
    ).toBe(true);
  });
  test("false for a carer or no session", () => {
    expect(isCareeDevice(session({ provider: "email" }))).toBe(false);
    expect(isCareeDevice(null)).toBe(false);
  });
});

describe("redeemPairingCode", () => {
  function fakeClient(hasSession: boolean) {
    const calls: string[] = [];
    const client = {
      auth: {
        getSession: async () => ({ data: { session: hasSession ? {} : null } }),
        signInAnonymously: async () => (calls.push("signInAnonymously"), { error: null }),
        refreshSession: async () => (calls.push("refreshSession"), { error: null }),
      },
      rpc: async (fn: string, args: unknown) => (
        calls.push(`${fn} ${JSON.stringify(args)}`),
        { data: "circle-1", error: null }
      ),
    } as unknown as NellClient;
    return { client, calls };
  }

  test("signs in anonymously, redeems the tidied code, then refreshes the session", async () => {
    const { client, calls } = fakeClient(false);
    await expect(redeemPairingCode(client, "ab3k-7mqp")).resolves.toBe("circle-1");
    expect(calls).toEqual([
      "signInAnonymously",
      'redeem_pairing_link {"p_code":"AB3K7MQP"}',
      "refreshSession",
    ]);
  });
  test("reuses an existing session", async () => {
    const { client, calls } = fakeClient(true);
    await redeemPairingCode(client, "AB3K7MQP");
    expect(calls[0]).toBe('redeem_pairing_link {"p_code":"AB3K7MQP"}');
  });
  test("rejects a malformed code without touching Supabase", async () => {
    const { client, calls } = fakeClient(false);
    await expect(redeemPairingCode(client, "nope")).rejects.toThrow(/pairing code/);
    expect(calls).toEqual([]);
  });
});
