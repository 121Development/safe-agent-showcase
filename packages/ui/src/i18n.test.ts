import { describe, expect, it } from "vitest";
import { STRINGS } from "./i18n";

describe("interface strings", () => {
  it("exist in English and Swedish with the same keys, none empty or identical", () => {
    expect(Object.keys(STRINGS.sv).sort()).toEqual(Object.keys(STRINGS.en).sort());
    for (const key of Object.keys(STRINGS.en) as (keyof typeof STRINGS.en)[]) {
      expect(STRINGS.en[key].trim()).not.toBe("");
      expect(STRINGS.sv[key].trim()).not.toBe("");
      expect(STRINGS.sv[key]).not.toBe(STRINGS.en[key]);
    }
  });
});
