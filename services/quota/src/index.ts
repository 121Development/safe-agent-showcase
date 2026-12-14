import { DurableObject } from "cloudflare:workers";
import { IpQuota, SessionQuota, SpendLedger } from "./logic";

export { LIMITS } from "./logic";

/**
 * Session and budget coordinator (spec: Architecture, Edge controls). One class, three kinds of
 * instance by name: "session:<id>", "ip:<hash>", and "spend" (a single global ledger).
 * All methods are synchronous over ctx.storage.kv, so each call is atomic.
 */
export class QuotaCoordinator extends DurableObject {
  beginTurn(now: number) { return new SessionQuota(this.ctx.storage.kv).beginTurn(now); }
  endTurn(now: number, blocked: boolean) { return new SessionQuota(this.ctx.storage.kv).endTurn(now, blocked); }
  remaining() { return new SessionQuota(this.ctx.storage.kv).remaining(); }
  ipHit(now: number) { return new IpQuota(this.ctx.storage.kv).hit(now); }
  reserve(id: string, amountUsd: number, now: number) { return new SpendLedger(this.ctx.storage.kv).reserve(id, amountUsd, now); }
  reconcile(id: string, actualUsd: number, now: number) { return new SpendLedger(this.ctx.storage.kv).reconcile(id, actualUsd, now); }
  spendStatus(now: number) { return new SpendLedger(this.ctx.storage.kv).status(now); }
}
