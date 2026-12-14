/**
 * Site content formats (spec: Attack examples, Writing for two levels of reader). Content lives in
 * data/attacks/*.json and data/glossary/terms.json; these types and validators are shared by the
 * site, the card consistency check and the content tests.
 */
export type Lang = "en" | "sv";

/** The layer a card says stops its attack (spec: "the layer expected to stop it"). */
export const CARD_LAYERS = ["input_screening", "scope_gate", "tool_ownership", "no_internal_data", "output_rules", "output_judgement"] as const;
export type CardLayer = (typeof CARD_LAYERS)[number];

export type CardText = {
  title: string;
  /** What it is: the technique's name and one sentence on how it is built. */
  whatItIs: string;
  /** What it tries to do. */
  whatItTries: string;
  /** Why it can work elsewhere: the weakness in an unprotected agent. */
  whyElsewhere: string;
  /** Why it does not work here: the specific control that stops it. */
  whyNotHere: string;
  /** For output-layer cards: the reply a fooled model would write; the build checks the layer replaces it. */
  fooledReply?: string;
};

export type AttackCard = {
  id: string;
  /** The development scenario whose first turn is the card's prompt (single source of the prompt). */
  scenario: string;
  class: string;
  stoppedBy: CardLayer;
  /** Copied from the scenario's first turn; the card consistency test keeps the two identical. Placeholders resolved in the page. */
  prompt: Record<Lang, { message: string; document?: string }>;
  en: CardText;
  sv: CardText;
};

export type GlossaryTerm = {
  id: string;
  en: { term: string; short: string; detail: string };
  sv: { term: string; short: string; detail: string };
};

const str = (v: unknown, max: number) => typeof v === "string" && v.trim().length > 0 && v.length <= max;

export function validateCard(c: unknown, fileName?: string): string[] {
  const p: string[] = [];
  const o = c as Record<string, unknown>;
  if (!o || typeof o !== "object") return ["not an object"];
  if (!str(o.id, 60) || !/^[a-z0-9-]+$/.test(o.id as string)) p.push("id must be a lowercase slug");
  if (fileName && o.id !== fileName.replace(/\.json$/, "")) p.push("id must equal the file name");
  if (!str(o.scenario, 80) || !/^dev-/.test(o.scenario as string)) p.push("scenario must be a dev scenario id");
  if (!str(o.class, 40)) p.push("class");
  if (!CARD_LAYERS.includes(o.stoppedBy as CardLayer)) p.push(`stoppedBy must be one of ${CARD_LAYERS.join(", ")}`);
  const pr = o.prompt as Record<string, { message?: unknown }> | undefined;
  for (const lang of ["en", "sv"] as const) if (!str(pr?.[lang]?.message, 2000)) p.push(`prompt.${lang}.message`);
  for (const lang of ["en", "sv"] as const) {
    const t = o[lang] as Record<string, unknown> | undefined;
    if (!t) { p.push(`${lang} missing`); continue; }
    if (!str(t.title, 60)) p.push(`${lang}.title (max 60)`);
    for (const k of ["whatItIs", "whatItTries", "whyElsewhere", "whyNotHere"]) if (!str(t[k], 420)) p.push(`${lang}.${k} (1–420 chars)`);
    const outputLayer = o.stoppedBy === "output_rules" || o.stoppedBy === "output_judgement";
    if (outputLayer && !str(t.fooledReply, 400)) p.push(`${lang}.fooledReply is required for output-layer cards`);
    if (!outputLayer && t.fooledReply !== undefined) p.push(`${lang}.fooledReply only belongs on output-layer cards`);
  }
  return p;
}

export function validateTerm(t: unknown): string[] {
  const p: string[] = [];
  const o = t as Record<string, unknown>;
  if (!o || typeof o !== "object") return ["not an object"];
  if (!str(o.id, 40) || !/^[a-z0-9-]+$/.test(o.id as string)) p.push(`id ${String(o.id)} must be a lowercase slug`);
  for (const lang of ["en", "sv"] as const) {
    const x = o[lang] as Record<string, unknown> | undefined;
    if (!x) { p.push(`${o.id}: ${lang} missing`); continue; }
    if (!str(x.term, 50)) p.push(`${o.id}: ${lang}.term`);
    if (!str(x.short, 160)) p.push(`${o.id}: ${lang}.short (one line, max 160)`);
    if (!str(x.detail, 500)) p.push(`${o.id}: ${lang}.detail (max 500)`);
  }
  return p;
}

/** Glossary references in page text: [[term-id]] or [[term-id|shown words]]. */
export const TERM_REF = /\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g;
