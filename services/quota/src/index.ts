import { DurableObject } from "cloudflare:workers";

/**
 * Session and budget coordinator (spec: Architecture, Edge controls).
 * Phase 0 stub: the class exists so the binding and migration can be deployed.
 * Phase 2 adds atomic session quotas, the one-turn-in-flight lock and the
 * daily spend reservation. These controls have no toggle (handover rule 3).
 */
export class QuotaCoordinator extends DurableObject {
  async ping(): Promise<string> {
    return "ok";
  }
}
