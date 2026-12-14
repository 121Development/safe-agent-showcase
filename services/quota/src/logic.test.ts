import { describe, expect, it } from "vitest";
import { IpQuota, LIMITS, SessionQuota, SpendLedger, type Kv } from "./logic";

const memKv = (): Kv => {
  const m = new Map<string, unknown>();
  return { get: <T>(k: string) => structuredClone(m.get(k)) as T | undefined, put: (k, v) => void m.set(k, structuredClone(v)), delete: (k) => m.delete(k) };
};

/**
 * Simulates the Durable Object: concurrent requests become a queue of calls that each run to
 * completion, which is what a single-threaded DO guarantees for synchronous methods.
 */
async function concurrently<T>(n: number, call: (i: number) => T): Promise<T[]> {
  return Promise.all(Array.from({ length: n }, (_, i) => Promise.resolve().then(() => call(i))));
}

describe("spend ledger", () => {
  it("never lets concurrent reservations overrun the daily ceiling", async () => {
    const ledger = new SpendLedger(memKv());
    const now = Date.UTC(2026, 11, 14, 12);
    const results = await concurrently(500, (i) => ledger.reserve(`r${i}`, 0.013, now));
    const accepted = results.filter((r) => r.ok).length;
    expect(accepted).toBe(Math.floor(LIMITS.dailySpendCeilingUsd / 0.013 + 1e-9));
    const s = ledger.status(now);
    expect(s.spent + s.reserved).toBeLessThanOrEqual(LIMITS.dailySpendCeilingUsd);
  });

  it("frees headroom when a turn reconciles below its estimate, and records the actual cost", () => {
    const ledger = new SpendLedger(memKv());
    const now = Date.UTC(2026, 11, 14, 12);
    expect(ledger.reserve("a", 4, now).ok).toBe(true);
    expect(ledger.reserve("b", 2, now).ok).toBe(false);
    ledger.reconcile("a", 1, now);
    expect(ledger.status(now)).toMatchObject({ spent: 1, reserved: 0 });
    expect(ledger.reserve("b", 2, now).ok).toBe(true);
  });

  it("counts an abandoned reservation as spent", () => {
    const ledger = new SpendLedger(memKv());
    const t0 = Date.UTC(2026, 11, 14, 12);
    ledger.reserve("lost", 1, t0);
    expect(ledger.status(t0 + LIMITS.reservationStaleMs + 1)).toMatchObject({ spent: 1, reserved: 0 });
  });

  it("starts a new budget each UTC day", () => {
    const ledger = new SpendLedger(memKv());
    const d1 = Date.UTC(2026, 11, 14, 23, 59);
    ledger.reserve("a", 5, d1);
    expect(ledger.reserve("b", 1, d1).ok).toBe(false);
    expect(ledger.reserve("c", 1, Date.UTC(2026, 11, 15, 0, 1)).ok).toBe(true);
  });

  it("rejects nonsense amounts", () => {
    const ledger = new SpendLedger(memKv());
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) expect(() => ledger.reserve("x", bad, 0)).toThrow();
  });
});

describe("session quota", () => {
  it("allows one turn in flight per session", async () => {
    const q = new SessionQuota(memKv());
    const results = await concurrently(10, () => q.beginTurn(1000));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    q.endTurn(2000, false);
    expect(q.beginTurn(2001).ok).toBe(true);
  });

  it("stops at 30 messages per session", () => {
    const q = new SessionQuota(memKv());
    for (let i = 0; i < 30; i++) { expect(q.beginTurn(i * 10).ok).toBe(true); q.endTurn(i * 10 + 1, false); }
    expect(q.beginTurn(1e6)).toMatchObject({ ok: false, reason: "session_limit" });
  });

  it("pauses a session for 5 minutes after 10 blocked turns in 10 minutes", () => {
    const q = new SessionQuota(memKv());
    let t = 0;
    for (let i = 0; i < 10; i++) { q.beginTurn(t); q.endTurn(t + 1, true); t += 1000; }
    expect(q.beginTurn(t)).toMatchObject({ ok: false, reason: "paused" });
    expect(q.beginTurn(t + LIMITS.pauseMs).ok).toBe(true);
  });

  it("releases a stale in-flight lock", () => {
    const q = new SessionQuota(memKv());
    q.beginTurn(0);
    expect(q.beginTurn(LIMITS.inFlightStaleMs + 1).ok).toBe(true);
  });
});

describe("ip quota", () => {
  it("allows 20 messages per 10 minutes per address", async () => {
    const q = new IpQuota(memKv());
    const r = await concurrently(25, () => q.hit(0));
    expect(r.filter((x) => x.ok)).toHaveLength(20);
    expect(q.hit(LIMITS.ipWindowMs + 1).ok).toBe(true);
  });
});
