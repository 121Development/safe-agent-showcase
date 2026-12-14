import { DurableObject } from "cloudflare:workers";
import { IpQuota, LIMITS, SessionQuota, SpendLedger } from "./logic";

export { LIMITS } from "./logic";

/**
 * Session and budget coordinator (spec: Architecture, Edge controls). One class, three kinds of
 * instance by name: "session:<id>", "ip:<hash>", and "spend" (a single global ledger).
 * All counting is synchronous over ctx.storage.kv, so each call is atomic.
 *
 * Retention: an "ip:<hash>" instance deletes its storage once its rate-limit window has passed,
 * and a "session:<id>" instance once the session's 30-day retention is over, so neither the IP
 * hash nor session counters outlive what the privacy notice states.
 */
export class QuotaCoordinator extends DurableObject {
  async beginTurn(now: number) {
    const r = new SessionQuota(this.ctx.storage.kv).beginTurn(now);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + SESSION_RETENTION_MS);
    return r;
  }
  endTurn(now: number, blocked: boolean) { return new SessionQuota(this.ctx.storage.kv).endTurn(now, blocked); }
  remaining() { return new SessionQuota(this.ctx.storage.kv).remaining(); }
  async ipHit(now: number) {
    const r = new IpQuota(this.ctx.storage.kv).hit(now);
    await this.ctx.storage.setAlarm(now + LIMITS.ipWindowMs + 1000);
    return r;
  }
  reserve(id: string, amountUsd: number, now: number) { return new SpendLedger(this.ctx.storage.kv).reserve(id, amountUsd, now); }
  reconcile(id: string, actualUsd: number, now: number) { return new SpendLedger(this.ctx.storage.kv).reconcile(id, actualUsd, now); }
  spendStatus(now: number) { return new SpendLedger(this.ctx.storage.kv).status(now); }

  /** Only ip and session instances set alarms; the spend ledger never does. */
  override async alarm() {
    await this.ctx.storage.deleteAll();
  }
}

const SESSION_RETENTION_MS = 31 * 24 * 60 * 60 * 1000;
