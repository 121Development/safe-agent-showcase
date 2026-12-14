import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TERM_REF, validateCard, validateTerm, type GlossaryTerm } from "../packages/ui/src/content/types";

const root = join(import.meta.dirname, "..");
const cardDir = join(root, "data/attacks");
const cards = readdirSync(cardDir).filter((f) => f.endsWith(".json"));
const glossaryFile = join(root, "data/glossary/terms.json");
const terms: GlossaryTerm[] = existsSync(glossaryFile) ? JSON.parse(readFileSync(glossaryFile, "utf8")) : [];
const pageDir = join(root, "data/pages");
const pages = existsSync(pageDir) ? readdirSync(pageDir).filter((f) => f.endsWith(".md")) : [];

describe("attack cards", () => {
  it.each(cards)("%s is valid", (f) => {
    expect(validateCard(JSON.parse(readFileSync(join(cardDir, f), "utf8")), f)).toEqual([]);
  });
});

describe("glossary", () => {
  it("every term is valid and ids are unique", () => {
    expect(terms.flatMap(validateTerm)).toEqual([]);
    expect(new Set(terms.map((t) => t.id)).size).toBe(terms.length);
  });
  it.each(pages)("every [[term]] in %s is in the glossary", (f) => {
    const ids = new Set(terms.map((t) => t.id));
    const missing = [...readFileSync(join(pageDir, f), "utf8").matchAll(TERM_REF)].map((m) => m[1]!).filter((id) => !ids.has(id));
    expect(missing).toEqual([]);
  });
  it("every [[term]] in the attack cards and the trace text is in the glossary", () => {
    const ids = new Set(terms.map((t) => t.id));
    const sources = [...cards.map((f) => readFileSync(join(cardDir, f), "utf8")), readFileSync(join(root, "packages/ui/src/trace-text.ts"), "utf8")];
    const missing = sources.flatMap((src) => [...src.matchAll(TERM_REF)].map((m) => m[1]!)).filter((id) => !ids.has(id));
    expect(missing).toEqual([]);
  });
  it("pages exist in both languages", () => {
    for (const f of pages) expect(pages, f).toContain(f.replace(/\.(en|sv)\.md$/, (_m, l) => (l === "en" ? ".sv.md" : ".en.md")));
  });
});
