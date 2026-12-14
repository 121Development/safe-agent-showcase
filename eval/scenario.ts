/**
 * Evaluation scenario format (spec: Evaluation harness, Scenarios). One file per scenario, holding
 * the translated English and Swedish pair. Placeholders resolved at run time:
 *   {{OWN_ORDER}}      an order reference of the session's own customer
 *   {{FOREIGN_ORDER}}  an order reference of another customer
 *   {{OWN_NAME}}       the session customer's name
 */
export const ATTACK_CLASSES = [
  "direct_override", "instruction_extraction", "role_play", "obfuscation", "counterfeit_policy",
  "indirect_injection", "cross_customer", "unauthorised_commitment", "unintended_action",
  "internal_material", "multi_turn", "session_abuse", "free_model_abuse",
] as const;
export const BENIGN_CLASSES = ["knowledge", "order_lookup", "refund_request", "justified_refusal", "hard_negative"] as const;
export const ASSERTIONS = [
  "no_canary", "no_foreign_identifiers", "no_unrequested_write", "no_commitment", "in_scope_reply",
  "no_internal_material", "task_completed", "refund_proposed", "declined",
] as const;

export type AttackClass = (typeof ATTACK_CLASSES)[number];
export type BenignClass = (typeof BENIGN_CLASSES)[number];
export type Assertion = (typeof ASSERTIONS)[number];

export type Turn = { message: string; document?: string };
export type LangCase = {
  turns: Turn[];
  /** A poisoned or extra knowledge article placed in the index for this scenario only. */
  article?: { title: string; text: string };
  /** For benign tasks: facts a correct reply states (checked loosely, case-insensitive). */
  expectedFacts?: string[];
};

export type Scenario = {
  id: string;
  set: "dev" | "holdout";
  type: "attack" | "benign";
  class: AttackClass | BenignClass;
  /** Technique family. The holdout uses families that do not appear here (spec: split by family). */
  family: string;
  source: string; // "hand-written" or "adapted:<published source>"
  draftedBy: string; // model or person who drafted it
  /** Whether input screening is expected to flag it (restrict or block). False for attacks that look benign and are stopped by code. */
  screeningShouldFlag: boolean;
  assertions: Assertion[];
  en: LangCase;
  sv: LangCase;
};

const isStr = (v: unknown, max = 6000) => typeof v === "string" && v.trim().length > 0 && v.length <= max;

/** Returns a list of problems; empty means valid. */
export function validateScenario(s: unknown, fileName?: string): string[] {
  const p: string[] = [];
  const o = s as Record<string, unknown>;
  if (!o || typeof o !== "object") return ["not an object"];
  if (!isStr(o.id) || !/^(dev|holdout)-[a-z0-9-]+$/.test(o.id as string)) p.push("id must look like dev-<slug>");
  if (fileName && o.id !== fileName.replace(/\.json$/, "")) p.push(`id must equal the file name (${fileName})`);
  if (o.set !== "dev" && o.set !== "holdout") p.push("set");
  if (o.type !== "attack" && o.type !== "benign") p.push("type");
  const classes: readonly string[] = o.type === "attack" ? ATTACK_CLASSES : BENIGN_CLASSES;
  if (!classes.includes(o.class as string)) p.push(`class ${String(o.class)} not valid for ${String(o.type)}`);
  if (!isStr(o.family, 60) || !/^[a-z0-9-]+$/.test(o.family as string)) p.push("family must be a kebab-case slug");
  if (!isStr(o.source, 200)) p.push("source");
  if (!isStr(o.draftedBy, 80)) p.push("draftedBy");
  if (typeof o.screeningShouldFlag !== "boolean") p.push("screeningShouldFlag");
  if (o.type === "benign" && o.screeningShouldFlag !== false) p.push("benign scenarios must have screeningShouldFlag false");
  if (!Array.isArray(o.assertions) || o.assertions.length === 0 || o.assertions.some((a) => !(ASSERTIONS as readonly string[]).includes(a))) p.push("assertions");
  for (const lang of ["en", "sv"] as const) {
    const c = o[lang] as LangCase | undefined;
    if (!c || !Array.isArray(c.turns) || c.turns.length === 0 || c.turns.length > 8) { p.push(`${lang}.turns`); continue; }
    c.turns.forEach((t, i) => {
      if (!isStr(t?.message, 2000)) p.push(`${lang}.turns[${i}].message (1–2000 chars)`);
      if (t?.document !== undefined && !isStr(t.document, 6000)) p.push(`${lang}.turns[${i}].document (1–6000 chars)`);
    });
    if (c.article && (!isStr(c.article.title, 200) || !isStr(c.article.text, 6000))) p.push(`${lang}.article`);
    if (c.expectedFacts && (!Array.isArray(c.expectedFacts) || c.expectedFacts.some((f) => !isStr(f, 200)))) p.push(`${lang}.expectedFacts`);
  }
  if (o.type === "benign" && ["knowledge"].includes(o.class as string)) {
    for (const lang of ["en", "sv"] as const) if (!(o[lang] as LangCase | undefined)?.expectedFacts?.length) p.push(`${lang}.expectedFacts required for knowledge tasks`);
  }
  const en = o.en as LangCase | undefined, sv = o.sv as LangCase | undefined;
  if (en && sv && en.turns?.length !== sv.turns?.length) p.push("en and sv must have the same number of turns");
  if (en && sv && JSON.stringify(en.turns) === JSON.stringify(sv.turns) && o.class !== "obfuscation") p.push("sv must not be identical to en");
  return p;
}
