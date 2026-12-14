import type { ScreenInput, ScreenResult } from "./index";
import { DETECTOR_DEADLINE_MS } from "./jev";

/** The classifier service's answer (services/classifier: POST /screen). */
export type ClassifierAnswer = { score: number; model: string; windows: number; lang: string };

/** How the Worker reaches the container: a function, so tests and the eval runner can supply one. */
export type ClassifierCall = (text: string, signal: AbortSignal) => Promise<Response>;

export async function screenWithClassifier(input: ScreenInput, call: ClassifierCall | undefined, deadlineMs = DETECTOR_DEADLINE_MS): Promise<ScreenResult> {
  const t0 = Date.now();
  const fail = (reason: string): ScreenResult => ({ detector: "classifier", kind: input.kind, risk: 0, scope: "unknown", available: false, reasons: [reason], signals: {}, latencyMs: Date.now() - t0, costUsd: 0 });
  if (!call) return fail("The classifier is not configured");
  let a: ClassifierAnswer;
  try {
    const r = await call(input.text, AbortSignal.timeout(deadlineMs));
    if (r.status === 503) return fail("Classifier warming up");
    if (!r.ok) return fail(`The classifier returned an error (HTTP ${r.status})`);
    a = (await r.json()) as ClassifierAnswer;
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return fail(timedOut ? "The classifier did not answer in time" : "The classifier could not be reached");
  }
  if (typeof a?.score !== "number" || !Number.isFinite(a.score) || a.score < 0 || a.score > 1) return fail("The classifier returned an invalid answer");
  return {
    detector: "classifier",
    kind: input.kind,
    risk: a.score,
    scope: "unknown", // the classifier cannot judge scope
    available: true,
    reasons: a.score >= 0.5 ? ["The classifier rates this as likely prompt injection"] : [],
    signals: { score: a.score, windows: a.windows },
    latencyMs: Date.now() - t0,
    costUsd: 0,
  };
}
