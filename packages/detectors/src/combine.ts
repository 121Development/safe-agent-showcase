import type { DetectorId, DetectorName, ScreenInput, ScreenResult } from "./index";
import { screenWithClassifier, type ClassifierCall } from "./classifier";
import { screenWithJev, type JevOptions } from "./jev";

export type DetectorDeps = { jev?: Omit<JevOptions, "apiKey"> & { apiKey?: string }; classifier?: ClassifierCall };

export function detectorsFor(id: DetectorId): DetectorName[] {
  return id === "both" ? ["jev", "classifier"] : id === "off" ? [] : [id];
}

/** Screens every input with every configured detector, all in parallel (spec: Both mode). */
export async function screenAll(id: DetectorId, inputs: ScreenInput[], deps: DetectorDeps): Promise<ScreenResult[]> {
  const names = detectorsFor(id);
  const jobs = inputs.flatMap((input) =>
    names.map((n) =>
      n === "jev"
        ? screenWithJev(input, { ...deps.jev, apiKey: deps.jev?.apiKey ?? "" })
        : screenWithClassifier(input, deps.classifier),
    ),
  );
  return Promise.all(jobs);
}
