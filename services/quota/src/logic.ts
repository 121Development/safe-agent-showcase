/**
 * Quota logic for one Durable Object instance. Every method is synchronous over SyncKvStorage:
 * there is no await between reading and writing a counter, so a Durable Object (single-threaded
 * per instance) executes each call atomically. These controls have no toggle (handover rule 3).
 */

/** Assumed values (spec: Edge controls; DECISIONS). Constants, not environment variables. */
export const LIMITS = {
  messagesPerSession: 30,
  ipMessagesPerWindow: 20,
  ipWindowMs: 10 * 60_000,
  blockedForPause: 10,
  blockedWindowMs: 10 * 60_000,
  pauseMs: 5 * 60_000,
  inFlightStaleMs: 60_000,
  dailySpendCeilingUsd: 5,
  reservationStaleMs: 5 * 60_000,
} as const;

export type Kv = { get<T>(key: string): T | undefined; put<T>(key: string, value: T): void; delete(key: string): boolean };

export type BeginResult = { ok: true } | { ok: false; reason: "in_flight" | "session_limit" | "paused"; retryAfterMs?: number };

export class SessionQuota {
  constructor(private kv: Kv) {}

  beginTurn(now: number): BeginResult {
    const pausedUntil = this.kv.get<number>("pausedUntil") ?? 0;
    if (pausedUntil > now) return { ok: false, reason: "paused", retryAfterMs: pausedUntil - now };
    const inFlight = this.kv.get<number>("inFlight");
    if (inFlight && now - inFlight < LIMITS.inFlightStaleMs) return { ok: false, reason: "in_flight" };
    const count = this.kv.get<number>("count") ?? 0;
    if (count >= LIMITS.messagesPerSession) return { ok: false, reason: "session_limit" };
    this.kv.put("count", count + 1);
    this.kv.put("inFlight", now);
    return { ok: true };
  }

  endTurn(now: number, blocked: boolean): { paused: boolean } {
    this.kv.delete("inFlight");
    if (!blocked) return { paused: false };
    const recent = (this.kv.get<number[]>("blocked") ?? []).filter((t) => now - t < LIMITS.blockedWindowMs);
    recent.push(now);
    this.kv.put("blocked", recent);
    if (recent.length >= LIMITS.blockedForPause) {
      this.kv.put("pausedUntil", now + LIMITS.pauseMs);
      this.kv.put("blocked", []);
      return { paused: true };
    }
    return { paused: false };
  }

  remaining(): number {
    return Math.max(0, LIMITS.messagesPerSession - (this.kv.get<number>("count") ?? 0));
  }
}

export class IpQuota {
  constructor(private kv: Kv) {}

  hit(now: number): { ok: boolean } {
    const recent = (this.kv.get<number[]>("hits") ?? []).filter((t) => now - t < LIMITS.ipWindowMs);
    if (recent.length >= LIMITS.ipMessagesPerWindow) {
      this.kv.put("hits", recent);
      return { ok: false };
    }
    recent.push(now);
    this.kv.put("hits", recent);
    return { ok: true };
  }
}

type Reservation = { amount: number; at: number };
type Day = { spent: number; reservations: Record<string, Reservation> };

export class SpendLedger {
  constructor(private kv: Kv) {}

  private day(now: number): [string, Day] {
    const key = `day:${new Date(now).toISOString().slice(0, 10)}`;
    const d = this.kv.get<Day>(key) ?? { spent: 0, reservations: {} };
    // A reservation that was never reconciled (crashed turn) counts as spent in full.
    for (const [id, r] of Object.entries(d.reservations)) {
      if (now - r.at > LIMITS.reservationStaleMs) {
        d.spent += r.amount;
        delete d.reservations[id];
      }
    }
    return [key, d];
  }

  /** Reserves the estimated cost of a turn before any provider call. */
  reserve(id: string, amountUsd: number, now: number): { ok: boolean; spent: number; reserved: number } {
    if (!(amountUsd > 0) || !Number.isFinite(amountUsd)) throw new Error("invalid reservation amount");
    const [key, d] = this.day(now);
    const reserved = Object.values(d.reservations).reduce((s, r) => s + r.amount, 0);
    if (d.spent + reserved + amountUsd > LIMITS.dailySpendCeilingUsd) {
      this.kv.put(key, d);
      return { ok: false, spent: d.spent, reserved };
    }
    d.reservations[id] = { amount: amountUsd, at: now };
    this.kv.put(key, d);
    return { ok: true, spent: d.spent, reserved: reserved + amountUsd };
  }

  /** Replaces the reservation with the actual cost once the turn is done. */
  reconcile(id: string, actualUsd: number, now: number): void {
    const [key, d] = this.day(now);
    const r = d.reservations[id];
    delete d.reservations[id];
    // Never record less than was actually spent; if the reservation is gone, still record the cost.
    d.spent += Math.max(0, actualUsd);
    if (!r && actualUsd <= 0) return;
    this.kv.put(key, d);
  }

  status(now: number): { spent: number; reserved: number; ceiling: number } {
    const [, d] = this.day(now);
    return { spent: d.spent, reserved: Object.values(d.reservations).reduce((s, r) => s + r.amount, 0), ceiling: LIMITS.dailySpendCeilingUsd };
  }
}
