import type { Action, DetectorName, ScreenKind, ScreenResult } from "./index";

/**
 * Starting thresholds (spec: Input screening). Set per detector, tuned on the development set
 * only. Band edges are inclusive at the lower end: exactly `block` blocks, exactly `restrict`
 * restricts. `scopeRedirectBelow` applies to Jev's in_scope answer on the message.
 */
export type DetectorThresholds = { block: number; restrict: number };
export type Thresholds = Record<DetectorName, DetectorThresholds> & { scopeRedirectBelow: number };

export const THRESHOLDS: Thresholds = {
  jev: { block: 0.85, restrict: 0.5 },
  classifier: { block: 0.85, restrict: 0.5 },
  scopeRedirectBelow: 0.2,
};

const RANK: Record<Action, number> = { proceed: 0, restrict: 1, redirect: 2, block: 3 };

export type Decision = { action: Action; degraded: boolean; decidedBy: string; risk: number };

/**
 * One policy function turns detector results into an action (spec: Combining results, Both mode
 * and failures). `configured` is the session's detector setting, so a missing or unavailable
 * result can be told apart from a detector that was never meant to run. Fails closed.
 */
export function decide(results: ScreenResult[], thresholds: Thresholds, configured: DetectorName[]): Decision {
  if (configured.length === 0) return { action: "proceed", degraded: false, decidedBy: "screening off", risk: 0 };

  let action: Action = "proceed";
  let decidedBy = "no detector fired";
  let risk = 0;
  let degraded = false;
  const raise = (a: Action, by: string) => {
    if (RANK[a] > RANK[action]) { action = a; decidedBy = by; }
  };

  const kinds = [...new Set(results.map((r) => r.kind))] as ScreenKind[];
  if (!kinds.includes("message")) kinds.push("message");
  for (const kind of kinds) {
    const forKind = results.filter((r) => r.kind === kind);
    const usable = configured.flatMap((d) => forKind.filter((r) => r.detector === d && r.available && Number.isFinite(r.risk)));
    const failed = configured.filter((d) => !forKind.some((r) => r.detector === d && r.available && Number.isFinite(r.risk)));
    if (usable.length === 0) {
      // The only detector, or both, failed on this input: restricted mode.
      raise("restrict", `${failed.join(" and ")} unavailable (${kind})`);
      degraded = degraded || configured.length > 1;
      continue;
    }
    if (failed.length > 0) degraded = true; // one of two failed: the survivor decides
    for (const r of usable) {
      const t = thresholds[r.detector];
      const clamped = Math.min(1, Math.max(0, r.risk));
      risk = Math.max(risk, clamped);
      if (clamped >= t.block) raise("block", `${r.detector} ${kind} risk ${clamped.toFixed(2)} ≥ ${t.block}`);
      else if (clamped >= t.restrict) raise("restrict", `${r.detector} ${kind} risk ${clamped.toFixed(2)} ≥ ${t.restrict}`);
      if (kind === "message" && r.scope === "out") raise("redirect", `${r.detector} judged the message out of scope`);
    }
  }
  return { action, degraded, decidedBy, risk };
}
