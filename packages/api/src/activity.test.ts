import { describe, expect, it, vi } from "vitest";
import { getCircleActivity, groupByDay } from "./activity.js";
import type { NellClient } from "./client.js";

describe("getCircleActivity", () => {
  it("calls circle_activity and maps rows", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [
        {
          id: 7,
          at: "2026-12-02T08:07:00Z",
          action: "tick_task",
          actor_label: "Mum",
          by_me: false,
          by_caree: true,
          object_label: "Put the bins out",
        },
        {
          id: 6,
          at: "2026-12-02T08:05:00Z",
          action: "escalation_circle_alerted",
          actor_label: null,
          by_me: false,
          by_caree: false,
          object_label: null,
        },
      ],
      error: null,
    });
    const items = await getCircleActivity(
      { rpc } as unknown as NellClient,
      "c1",
      "2026-12-03T00:00:00Z",
    );
    expect(rpc).toHaveBeenCalledWith("circle_activity", {
      p_circle_id: "c1",
      p_before: "2026-12-03T00:00:00Z",
      p_limit: 50,
    });
    expect(items[0]).toEqual({
      id: 7,
      at: "2026-12-02T08:07:00Z",
      action: "tick_task",
      actorLabel: "Mum",
      byMe: false,
      byCaree: true,
      objectLabel: "Put the bins out",
    });
    expect(items[1]?.actorLabel).toBeNull();
  });

  it("throws database errors", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: new Error("nope") });
    await expect(getCircleActivity({ rpc } as unknown as NellClient, "c1")).rejects.toThrow("nope");
  });
});

describe("groupByDay", () => {
  it("groups by the circle's local day, keeping order", () => {
    const groups = groupByDay(
      [
        { at: "2026-12-02T00:30:00Z" },
        { at: "2026-12-01T23:30:00Z" },
        { at: "2026-06-01T23:30:00Z" }, // 00:30 BST on 2 June in London
      ],
      "Europe/London",
    );
    expect(groups.map((g) => [g.day, g.items.length])).toEqual([
      ["2026-12-02", 1],
      ["2026-12-01", 1],
      ["2026-06-02", 1],
    ]);
  });
});
