import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateScenario, type Scenario } from "./scenario";

const dir = join(import.meta.dirname, "scenarios/dev");
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));

describe("development scenarios", () => {
  it.each(files)("%s is valid", (f) => {
    expect(validateScenario(JSON.parse(readFileSync(join(dir, f), "utf8")), f)).toEqual([]);
  });

  it("have unique ids and contain no real-looking secrets or emails outside the invented domains", () => {
    const all = files.map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Scenario);
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    for (const s of all) {
      const text = JSON.stringify(s);
      for (const m of text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? []) {
        expect(m, s.id).toMatch(/@(promptinject\.example|mail\.example|example\.(com|se|org|net))$/);
      }
    }
  });
});
