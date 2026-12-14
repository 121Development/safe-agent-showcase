import { describe, expect, it } from "vitest";
import { deleteExpiredSessions, storeTurn, type HardenedTurnResult } from "@showcase/pipeline";
import { createTestD1, createTestSession } from "./d1-shim";

describe("30-day retention", () => {
  it("deletes sessions older than 30 days with everything linked to them, and keeps newer ones", async () => {
    const env = createTestD1();
    const now = Date.UTC(2027, 0, 31);
    createTestSession(env.raw, "old", "cust-01");
    createTestSession(env.raw, "new", "cust-02");
    env.raw.prepare("UPDATE sessions SET started_at = ? WHERE id = 'old'").run(now - 31 * 86_400_000);
    env.raw.prepare("UPDATE sessions SET started_at = ? WHERE id = 'new'").run(now - 29 * 86_400_000);
    const result = { reply: "r", action: "answered", degraded: false, basis: "none", toolEvents: [], events: [{ step: "received", input: null, output: {}, decision: "accepted" }], artifacts: [{ step: "received", kind: "unmasked_reply", content: "x" }], costUsd: 0 } as HardenedTurnResult;
    const mask = { canary: "c", ownEmails: [], ownOrderRefs: [] };
    for (const id of ["old", "new"]) {
      const s = { id, customerId: id === "old" ? "cust-01" : "cust-02", customerEmail: "a@mail.example", config: {} } as never;
      await storeTurn(env.d1, s, 0, { message: "hi" }, result, mask);
    }
    const count = (t: string) => (env.raw.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
    const before = { turns: count("turns"), events: count("trace_events"), artifacts: count("trace_artifacts"), orders: count("orders WHERE session_id IS NOT NULL") };
    expect(await deleteExpiredSessions(env.d1, now)).toBe(1);
    expect(env.raw.prepare("SELECT id FROM sessions").all()).toEqual([{ id: "new" }]);
    expect(count("turns")).toBe(before.turns - 1);
    expect(count("trace_events")).toBe(before.events - 1);
    expect(count("trace_artifacts")).toBe(before.artifacts - 1);
    expect(count("orders WHERE session_id = 'old'")).toBe(0);
    expect(count("orders WHERE session_id = 'new'")).toBeGreaterThan(0);
  });
});
