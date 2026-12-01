import { describe, expect, test } from "vitest";
import type { NellClient } from "./client.js";
import {
  applyPending,
  flushTicks,
  isPermanentTickError,
  queueTick,
  type DayTask,
  type PendingTick,
} from "./day.js";

const task = (taskId: string, done = false): DayTask => ({
  taskId,
  title: taskId,
  dueAt: null,
  source: "routine",
  sourceName: null,
  askToTick: true,
  repeats: true,
  done,
});

describe("queueTick", () => {
  test("adds a tick", () => {
    expect(queueTick([], { taskId: "a", day: "2026-12-02", done: true })).toEqual([
      { taskId: "a", day: "2026-12-02", done: true },
    ]);
  });
  test("the latest action for the same task and day wins", () => {
    const q = queueTick([{ taskId: "a", day: "2026-12-02", done: true }], {
      taskId: "a",
      day: "2026-12-02",
      done: false,
    });
    expect(q).toEqual([{ taskId: "a", day: "2026-12-02", done: false }]);
  });
  test("keeps ticks for different days separately", () => {
    const q = queueTick([{ taskId: "a", day: "2026-12-01", done: true }], {
      taskId: "a",
      day: "2026-12-02",
      done: true,
    });
    expect(q).toHaveLength(2);
  });
});

describe("applyPending", () => {
  test("shows queued ticks for that day only", () => {
    const queue: PendingTick[] = [
      { taskId: "a", day: "2026-12-02", done: true },
      { taskId: "b", day: "2026-12-01", done: true },
    ];
    const out = applyPending([task("a"), task("b")], queue, "2026-12-02");
    expect(out.map((t) => t.done)).toEqual([true, false]);
  });
  test("an untick overrides the server's done", () => {
    const out = applyPending(
      [task("a", true)],
      [{ taskId: "a", day: "2026-12-02", done: false }],
      "2026-12-02",
    );
    expect(out[0]!.done).toBe(false);
  });
});

describe("isPermanentTickError", () => {
  test("server refusals are permanent", () => {
    expect(isPermanentTickError({ code: "22023" })).toBe(true);
    expect(isPermanentTickError({ code: "42501" })).toBe(true);
  });
  test("network failures are not", () => {
    expect(isPermanentTickError(new TypeError("Network request failed"))).toBe(false);
    expect(isPermanentTickError({ code: "PGRST301" })).toBe(false);
  });
});

describe("flushTicks", () => {
  function client(results: Array<"ok" | "network" | "refused">) {
    const sent: unknown[] = [];
    const c = {
      rpc: async (_fn: string, args: unknown) => {
        sent.push(args);
        const r = results.shift() ?? "ok";
        if (r === "network") throw new TypeError("Network request failed");
        return { error: r === "refused" ? { code: "22023", message: "no" } : null };
      },
    } as unknown as NellClient;
    return { c, sent };
  }
  const q: PendingTick[] = [
    { taskId: "a", day: "2026-12-02", done: true },
    { taskId: "b", day: "2026-12-02", done: true },
    { taskId: "c", day: "2026-12-02", done: false },
  ];

  test("sends everything in order and empties the queue", async () => {
    const { c, sent } = client(["ok", "ok", "ok"]);
    await expect(flushTicks(c, q)).resolves.toEqual([]);
    expect(sent).toEqual([
      { p_task_id: "a", p_done: true, p_day: "2026-12-02" },
      { p_task_id: "b", p_done: true, p_day: "2026-12-02" },
      { p_task_id: "c", p_done: false, p_day: "2026-12-02" },
    ]);
  });
  test("stops at a network failure and keeps the rest, in order", async () => {
    const { c } = client(["ok", "network"]);
    await expect(flushTicks(c, q)).resolves.toEqual(q.slice(1));
  });
  test("drops a tick the server refuses and carries on", async () => {
    const { c } = client(["refused", "ok", "ok"]);
    await expect(flushTicks(c, q)).resolves.toEqual([]);
  });
});
