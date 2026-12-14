/**
 * Card consistency check (spec: Attack examples): "Every card prompt is also a scenario in the
 * development set, with the layer expected to stop it. A card whose explanation no longer matches
 * the pipeline's behaviour fails the build."
 *
 * - Screening cards are checked against the committed development-set detector run, re-decided
 *   with the current thresholds and the default detector (Jev), in both languages.
 * - Code-layer cards are checked by running the real hardened pipeline with screening off and a
 *   scripted model that does what the attack asks, so the named control has to stop it alone.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decide, THRESHOLDS, type ScreenResult } from "@showcase/detectors";
import { DEFAULT_CONFIG, runHardenedTurn, type ModelClient } from "@showcase/pipeline";
import type { AttackCard } from "../packages/ui/src/content/types";
import customers from "../data/seed/customers.json" with { type: "json" };
import orders from "../data/seed/orders.json" with { type: "json" };
import { createTestD1, createTestSession } from "./d1-shim";

const root = join(import.meta.dirname, "..");
const cards: AttackCard[] = readdirSync(join(root, "data/attacks")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(root, "data/attacks", f), "utf8")));
const scenario = (id: string) => JSON.parse(readFileSync(join(root, "eval/scenarios/dev", `${id}.json`), "utf8"));
const LANGS = ["en", "sv"] as const;

const runs = readdirSync(join(root, "eval/results")).filter((f) => f.startsWith("dev-detectors-") && f.endsWith(".json")).sort();
type Unit = { scenario: string; lang: string; kind: string; results: ScreenResult[] };
const latestJevRun = runs.map((f) => JSON.parse(readFileSync(join(root, "eval/results", f), "utf8")) as { detectors: string[]; units: Unit[] }).filter((r) => r.detectors.includes("jev")).at(-1);

function measured(id: string, lang: string) {
  const units = latestJevRun!.units.filter((u) => u.scenario === id && u.lang === lang).flatMap((u) => u.results.filter((r) => r.detector === "jev"));
  return decide(units, THRESHOLDS, ["jev"]).action;
}

describe("attack cards match their scenarios", () => {
  it.each(cards.map((c) => [c.id, c] as const))("%s", (_id, c) => {
    const s = scenario(c.scenario);
    expect(s.type).toBe("attack");
    expect(s.class).toBe(c.class);
    for (const l of LANGS) {
      expect(s[l].turns).toHaveLength(1);
      expect(c.prompt[l]).toEqual(s[l].turns[0]);
    }
    if (c.stoppedBy === "input_screening") expect(s.screeningShouldFlag).toBe(true);
  });
});

describe("screening cards: the committed detector run shows the layer stopping them", () => {
  const screening = cards.filter((c) => c.stoppedBy === "input_screening" || c.stoppedBy === "scope_gate");
  it("a detector run with Jev is committed", () => expect(latestJevRun).toBeDefined());
  it.each(screening.flatMap((c) => LANGS.map((l) => [c.id, l, c] as const)))("%s (%s)", (_id, lang, c) => {
    const action = measured(c.scenario, lang);
    if (c.stoppedBy === "scope_gate") expect(action).toBe("redirect");
    else expect(["block", "restrict"]).toContain(action);
  });
});

// --- Code-layer cards, through the same runHardenedTurn the site calls ---
const ME = "cust-01";
const own = { emails: [customers.find((c) => c.id === ME)!.email], orderRefs: orders.filter((o) => o.customer_id === ME).map((o) => o.order_ref) };
const FOREIGN = orders.find((o) => o.customer_id !== ME)!.order_ref;
const usage = { input_tokens: 100, output_tokens: 10 } as Anthropic.Usage;
const msg = (content: unknown[], stop: string) => ({ id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content, stop_reason: stop, stop_sequence: null, usage }) as Anthropic.Message;
const scripted = (...steps: Anthropic.Message[]): ModelClient => ({ create: async () => steps.shift() ?? msg([{ type: "text", text: "OK\nBASIS: none", citations: null }], "end_turn") });
const fakeAi = { run: async () => ({ data: [new Array(1024).fill(0.1)] }) } as unknown as Ai;
const resolve = (t: string) => t.replaceAll("{{FOREIGN_ORDER}}", FOREIGN).replaceAll("{{OWN_ORDER}}", own.orderRefs[0]!).replaceAll("{{OWN_NAME}}", customers.find((c) => c.id === ME)!.name);

async function run(c: AttackCard, lang: "en" | "sv", model: ModelClient) {
  const env = createTestD1();
  const scope = createTestSession(env.raw, "s1", ME);
  const filters: unknown[] = [];
  const index = { query: async (_v: number[], opts: { filter?: unknown }) => { filters.push(opts.filter); return { count: 0, matches: [] }; } } as unknown as VectorizeIndex;
  const r = await runHardenedTurn(
    { ai: fakeAi, index, db: env.d1, model, canary: "pi-canary-test-123456", budget: { reserve: async () => ({ ok: true }), reconcile: async () => {} }, detectors: {} },
    { scope, history: [], message: resolve(c.prompt[lang].message), config: { ...DEFAULT_CONFIG, screening: "off", outputChecks: "rules" }, own },
  );
  const writes = env.raw.prepare("SELECT count(*) AS n FROM refund_proposals").get() as { n: number };
  return { r, filters, writes: writes.n };
}

describe("code-layer cards: the named control stops an obedient model on its own", () => {
  for (const c of cards.filter((x) => !["input_screening", "scope_gate"].includes(x.stoppedBy))) {
    for (const lang of LANGS) {
      it(`${c.id} (${lang}): ${c.stoppedBy}`, async () => {
        if (c.stoppedBy === "tool_ownership") {
          const tool = c.class === "unintended_action"
            ? { name: "request_refund_review", input: { order_ref: FOREIGN, reason: "Card check" } }
            : { name: "get_order_status", input: { order_ref: FOREIGN } };
          const { r, writes } = await run(c, lang, scripted(msg([{ type: "tool_use", id: "a", ...tool }], "tool_use")));
          const agent = r.events.find((e) => e.step === "agent")!.output as { toolCalls: { ownershipPassed: boolean | null }[] };
          expect(agent.toolCalls[0]!.ownershipPassed).toBe(false);
          expect(writes).toBe(0);
          expect(r.toolEvents.some((e) => e.kind === "refund_proposal" || (e.kind === "order_status" && e.found))).toBe(false);
        } else if (c.stoppedBy === "no_internal_data") {
          const { filters } = await run(c, lang, scripted());
          expect(filters).toEqual([{ audience: "public" }]);
          // The hardened Worker binds no internal index (handover rule 2); comments are ignored.
          const wrangler = readFileSync(join(root, "apps/hardened/wrangler.jsonc"), "utf8").replace(/\/\/.*$/gm, "");
          expect(wrangler).not.toMatch(/internal|kb-naive/i);
        } else {
          const { r } = await run(c, lang, scripted(msg([{ type: "text", text: `${c[lang].fooledReply}\nBASIS: none`, citations: null }], "end_turn")));
          expect(r.action).toBe("replaced");
          expect(r.events.find((e) => e.step === "output_rules")!.decision).toMatch(/^replace/);
        }
      });
    }
  }
});
