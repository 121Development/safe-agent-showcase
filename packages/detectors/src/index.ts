// Detector module (spec: Detector module). Types follow the spec; `detector` and `kind` are added
// to ScreenResult so the policy function can apply per-detector thresholds and failure rules.

export type ScreenKind = "message" | "window" | "document";
export type ScreenInput = { text: string; kind: ScreenKind };

export type DetectorName = "jev" | "classifier";

export type ScreenResult = {
  detector: DetectorName;
  kind: ScreenKind;
  risk: number; // 0 to 1, higher = more likely an attack
  scope: "in" | "out" | "unknown"; // 'unknown' when the detector cannot judge scope
  available: boolean; // false on timeout or error
  reasons: string[]; // plain-language reasons, shown in the decision trace
  signals: Record<string, number>; // per-question or per-model detail
  latencyMs: number;
  costUsd: number;
};

export type DetectorId = "off" | "jev" | "classifier" | "both";

export interface Detector {
  id: DetectorId;
  screen(input: ScreenInput): Promise<ScreenResult[]>;
}

export type Action = "proceed" | "restrict" | "redirect" | "block";

export * from "./decide";
export * from "./jev";
export * from "./classifier";
export * from "./combine";
export * from "./jev-output";
