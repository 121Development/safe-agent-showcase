// Detector module types, as fixed in the spec (Detector module). Implementations arrive in phase 3.

export type ScreenInput = { text: string; kind: "message" | "window" | "document" };

export type ScreenResult = {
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
  screen(input: ScreenInput): Promise<ScreenResult>;
}

export type Action = "proceed" | "restrict" | "redirect" | "block";
