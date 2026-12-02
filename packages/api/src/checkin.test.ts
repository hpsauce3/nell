import { expect, test } from "vitest";
import type { NellClient } from "./client.js";
import { formatCheckinBy, submitCheckIn } from "./checkin.js";

test("formatCheckinBy", () => {
  expect(formatCheckinBy("09:15:00")).toBe("9:15am");
  expect(formatCheckinBy("12:00:00")).toBe("12:00pm");
  expect(formatCheckinBy("00:30:00")).toBe("12:30am");
  expect(formatCheckinBy("18:05:00")).toBe("6:05pm");
});

function fake() {
  const calls: unknown[] = [];
  const client = {
    rpc: async (fn: string, args: unknown) => (
      calls.push([fn, args]),
      { data: "ci-1", error: null }
    ),
  } as unknown as NellClient;
  return { client, calls };
}

test("a good check-in never shares", async () => {
  const { client, calls } = fake();
  await submitCheckIn(client, { mood: "good", shareLow: true, lowTitle: "x" });
  expect(calls).toEqual([["submit_check_in", { p_mood: "good", p_share_low: false }]]);
});

test("'Not so good' with her yes sends the title", async () => {
  const { client, calls } = fake();
  await submitCheckIn(client, {
    mood: "low",
    shareLow: true,
    lowTitle: "Pat isn't feeling so good this morning.",
  });
  expect(calls).toEqual([
    [
      "submit_check_in",
      { p_mood: "low", p_share_low: true, p_low_title: "Pat isn't feeling so good this morning." },
    ],
  ]);
});

test("'Not so good' without her yes shares nothing", async () => {
  const { client, calls } = fake();
  await submitCheckIn(client, { mood: "low", shareLow: false, lowTitle: "x" });
  expect(calls).toEqual([["submit_check_in", { p_mood: "low", p_share_low: false }]]);
});
