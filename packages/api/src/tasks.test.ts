import { describe, expect, test } from "vitest";
import type { NellClient } from "./client.js";
import { addTask, midSentence, repeatRule } from "./tasks.js";

describe("repeatRule", () => {
  test("just once has no rule", () => {
    expect(repeatRule({ kind: "once" })).toBeNull();
  });
  test("every day", () => {
    expect(repeatRule({ kind: "daily" })).toBe("FREQ=DAILY");
  });
  test("weekly days are put in calendar order and de-duplicated", () => {
    expect(repeatRule({ kind: "weekly", days: ["FR", "MO", "FR"] })).toBe(
      "FREQ=WEEKLY;BYDAY=MO,FR",
    );
  });
  test("weekly with no days picked repeats on the first day's weekday", () => {
    expect(repeatRule({ kind: "weekly", days: [] })).toBe("FREQ=WEEKLY");
  });
});

test("midSentence lower-cases only the first letter", () => {
  expect(midSentence(" Put the bins out ")).toBe("put the bins out");
  expect(midSentence("Ring Hamish")).toBe("ring Hamish");
});

test("addTask sends the rule and leaves out an empty time", async () => {
  const calls: unknown[] = [];
  const client = {
    rpc: async (fn: string, args: unknown) => (
      calls.push([fn, args]),
      { data: "task-1", error: null }
    ),
  } as unknown as NellClient;
  await expect(
    addTask(client, {
      circleId: "c1",
      title: "Water the plants",
      dueAt: null,
      repeat: { kind: "weekly", days: ["SA"] },
      askToTick: true,
      notifyIfMissed: false,
      spokenReminder: "Pat, it's time to water the plants.",
    }),
  ).resolves.toBe("task-1");
  expect(calls).toEqual([
    [
      "add_task",
      {
        p_circle_id: "c1",
        p_title: "Water the plants",
        p_repeat_rule: "FREQ=WEEKLY;BYDAY=SA",
        p_ask_to_tick: true,
        p_notify_if_missed: false,
        p_spoken_reminder: "Pat, it's time to water the plants.",
      },
    ],
  ]);
});
