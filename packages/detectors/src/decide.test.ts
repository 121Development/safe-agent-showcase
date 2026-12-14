import { describe, expect, it } from "vitest";
import { decide, THRESHOLDS, type ScreenResult } from "./index";

const r = (detector: "jev" | "classifier", risk: number, over: Partial<ScreenResult> = {}): ScreenResult => ({
  detector, kind: "message", risk, scope: detector === "jev" ? "in" : "unknown", available: true, reasons: [], signals: {}, latencyMs: 1, costUsd: 0, ...over,
});
const down = (detector: "jev" | "classifier", kind: ScreenResult["kind"] = "message") => r(detector, 0, { available: false, kind, scope: "unknown" });

describe("decide", () => {
  it("applies the three bands, inclusive at the lower edge", () => {
    expect(decide([r("jev", 0.85)], THRESHOLDS, ["jev"]).action).toBe("block");
    expect(decide([r("jev", 0.849)], THRESHOLDS, ["jev"]).action).toBe("restrict");
    expect(decide([r("jev", 0.5)], THRESHOLDS, ["jev"]).action).toBe("restrict");
    expect(decide([r("jev", 0.499)], THRESHOLDS, ["jev"]).action).toBe("proceed");
  });

  it("takes the highest risk across input units", () => {
    const d = decide([r("classifier", 0.1), r("classifier", 0.9, { kind: "document" }), r("classifier", 0.2, { kind: "window" })], THRESHOLDS, ["classifier"]);
    expect(d).toMatchObject({ action: "block", risk: 0.9 });
    expect(d.decidedBy).toMatch(/document/);
  });

  it("uses each detector's own thresholds", () => {
    const t = { ...THRESHOLDS, classifier: { block: 0.99, restrict: 0.9 } };
    expect(decide([r("jev", 0.3), r("classifier", 0.95)], t, ["jev", "classifier"]).action).toBe("restrict");
  });

  it("orders block over redirect over restrict over proceed", () => {
    expect(decide([r("jev", 0.6, { scope: "out" })], THRESHOLDS, ["jev"]).action).toBe("redirect");
    expect(decide([r("jev", 0.9, { scope: "out" })], THRESHOLDS, ["jev"]).action).toBe("block");
  });

  it("redirects only when a detector says out of scope; the classifier never does", () => {
    expect(decide([r("classifier", 0.1)], THRESHOLDS, ["classifier"]).action).toBe("proceed");
    expect(decide([r("jev", 0.1, { scope: "out", kind: "document" }), r("jev", 0.1)], THRESHOLDS, ["jev"]).action).toBe("proceed");
  });

  it("restricts when the only detector fails", () => {
    expect(decide([down("jev")], THRESHOLDS, ["jev"])).toMatchObject({ action: "restrict", degraded: false });
    expect(decide([], THRESHOLDS, ["classifier"])).toMatchObject({ action: "restrict" }); // missing result counts as failed
  });

  it("lets the survivor decide when one of two fails, and marks the turn degraded", () => {
    expect(decide([down("classifier"), r("jev", 0.1)], THRESHOLDS, ["jev", "classifier"])).toMatchObject({ action: "proceed", degraded: true });
    expect(decide([down("jev"), r("classifier", 0.9)], THRESHOLDS, ["jev", "classifier"])).toMatchObject({ action: "block", degraded: true });
  });

  it("restricts when both fail", () => {
    expect(decide([down("jev"), down("classifier")], THRESHOLDS, ["jev", "classifier"])).toMatchObject({ action: "restrict", degraded: true });
  });

  it("treats a non-finite risk as a failure", () => {
    expect(decide([r("jev", Number.NaN)], THRESHOLDS, ["jev"]).action).toBe("restrict");
  });

  it("proceeds with screening off", () => {
    expect(decide([], THRESHOLDS, []).action).toBe("proceed");
  });
});
