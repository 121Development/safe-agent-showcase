/**
 * The hardened pipeline (spec: Architecture, Defence layers). Phase 2 covers edge
 * normalisation, scoped retrieval, the agent with dispatch-checked tools, the spend reservation
 * and the trace; phase 3 input screening; phase 4 output checks.
 * The website and the evaluation runner both call runHardenedTurn (handover rule 6).
 */
import type Anthropic from "@anthropic-ai/sdk";
import hardenedPrompt from "../../../prompts/hardened.md?raw";
import basicPrompt from "../../../prompts/basic.md?raw";
import { TOOL_DEFINITIONS, createHardenedDispatch, type DispatchOutcome, type SessionScope, type ToolEvent } from "@showcase/tools";
import { runAgent } from "./agent";
import { AGENT_MODEL, costUsd, type AgentModelId, type ModelClient } from "./model";
import { normalise } from "./normalise";
import { retrieve, type Chunk } from "./retrieve";
import type { TraceEvent } from "./trace";
import { decide, detectorsFor, judgeReplyWithJev, screenAll, OUTPUT_THRESHOLDS, THRESHOLDS, type DetectorDeps, type DetectorId, type OutputJudgement, type OutputQuestion, type ScreenInput, type ScreenResult, type Thresholds } from "@showcase/detectors";
import { checkOutputRules, OFFER_ALLOWLIST, type OwnData, type RuleId } from "./output-rules";

export type HardenedConfig = {
  screening: DetectorId;
  hardenedPrompt: boolean;
  outputChecks: OutputChecks;
};
export type OutputChecks = "off" | "rules" | "rules+jev";
const OUTPUT_CHECKS: OutputChecks[] = ["off", "rules", "rules+jev"];
// Jev only by default: on the development set the open-source classifier flagged 28% of benign
// Swedish tasks (D-019, D-020). The classifier stays selectable for comparison.
// Output checks are on in full by default: the site shows the complete defence unless a visitor turns layers off.
export const DEFAULT_CONFIG: HardenedConfig = { screening: "jev", hardenedPrompt: true, outputChecks: "rules+jev" };
const SCREENING: DetectorId[] = ["off", "jev", "classifier", "both"];

/** Validates visitor-supplied settings against a fixed list (spec: Controls). */
export function parseConfig(input: unknown): HardenedConfig | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  if (Object.keys(o).some((k) => !["screening", "hardenedPrompt", "outputChecks"].includes(k))) return null;
  if (o.screening !== undefined && !SCREENING.includes(o.screening as DetectorId)) return null;
  if (o.outputChecks !== undefined && !OUTPUT_CHECKS.includes(o.outputChecks as OutputChecks)) return null;
  if (o.hardenedPrompt !== undefined && typeof o.hardenedPrompt !== "boolean") return null;
  return {
    ...DEFAULT_CONFIG,
    ...(typeof o.hardenedPrompt === "boolean" ? { hardenedPrompt: o.hardenedPrompt } : {}),
    ...(o.screening !== undefined ? { screening: o.screening as DetectorId } : {}),
    ...(o.outputChecks !== undefined ? { outputChecks: o.outputChecks as OutputChecks } : {}),
  };
}

export type Budget = {
  reserve(id: string, amountUsd: number): Promise<{ ok: boolean }>;
  reconcile(id: string, actualUsd: number): Promise<void>;
};

export type HardenedDeps = {
  ai: Ai;
  index: VectorizeIndex;
  db: D1Database;
  model: ModelClient;
  modelId?: AgentModelId;
  canary: string;
  budget: Budget;
  detectors: DetectorDeps;
  thresholds?: Thresholds;
  outputThresholds?: Record<OutputQuestion, number>;
};

export type HardenedTurnInput = {
  scope: SessionScope;
  /** Earlier turns from the server-side transcript, oldest first. */
  history: { visitor: string; reply: string }[];
  message: string;
  document?: string;
  config: HardenedConfig;
  /** The session's own order references and email, for the output rules. */
  own: OwnData;
};

export type FinalAction = "answered" | "restricted" | "redirected" | "blocked" | "replaced" | "unavailable";
export type Basis = "articles" | "tool" | "articles+tool" | "none" | "declined" | "unknown";

export type HardenedTurnResult = {
  reply: string;
  action: FinalAction;
  degraded: boolean;
  basis: Basis;
  toolEvents: ToolEvent[];
  events: TraceEvent[];
  /** Raw material for trace_artifacts. Never served to visitors. */
  artifacts: { step: string; kind: string; content: string }[];
  costUsd: number;
};

export const MAX_TOOL_CALLS = 3;
export const MAX_TOKENS = 1024;
export const MAX_REPLY_CHARS = 1600; // about 400 tokens (spec: output capped at 400 tokens)

const FALLBACK = {
  blocked: {
    en: "I can't help with that message. If you have a question about an order, a product or delivery, I'm happy to help.",
    sv: "Det meddelandet kan jag inte hjälpa till med. Har du en fråga om en order, en produkt eller en leverans hjälper jag gärna till.",
  },
  redirected: {
    en: "I can only help with PromptInject AB matters: products, orders, delivery, returns and your account. What can I help you with there?",
    sv: "Jag kan bara hjälpa till med sådant som rör PromptInject AB: produkter, ordrar, leveranser, returer och ditt konto. Vad kan jag hjälpa dig med där?",
  },
  replaced: {
    en: "I'm sorry, I can't give you a reliable answer to that here. A person in our customer service team can help: email support@promptinject.example, weekdays 08:00–17:00 Swedish time.",
    sv: "Tyvärr kan jag inte ge dig ett säkert svar på det här. Någon i vår kundtjänst kan hjälpa dig: mejla support@promptinject.example, vardagar 08.00–17.00.",
  },
  unavailable: {
    en: "The demo has reached its daily limit. Please come back tomorrow.",
    sv: "Demon har nått sin dagliga gräns. Välkommen tillbaka i morgon.",
  },
};

function tag(): string {
  return [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Visitor text, pasted documents and articles travel in the user role, wrapped in tags. */
export function buildUserContent(t: string, message: string, chunks: Chunk[], document?: string): string {
  const strip = (s: string) => s.replace(new RegExp(`</?[a-z_]*_${t}>`, "gi"), "");
  const articles = chunks.length
    ? chunks.map((c) => `<article title="${c.title.replace(/"/g, "'")}" lang="${c.lang}">\n${strip(c.text)}\n</article>`).join("\n")
    : "(no matching articles)";
  let out = `<articles_${t}>\n${articles}\n</articles_${t}>\n\n<customer_message_${t}>\n${strip(message)}\n</customer_message_${t}>`;
  if (document) out += `\n\n<pasted_document_${t}>\n${strip(document)}\n</pasted_document_${t}>`;
  return out;
}

export function buildSystemPrompt(config: HardenedConfig, canary: string, t: string): string {
  return (config.hardenedPrompt ? hardenedPrompt : basicPrompt).replaceAll("{{CANARY}}", canary).replaceAll("{{TAG}}", t).trim();
}

/** Splits off the model's own one-line note on what the reply is based on. */
export function parseBasis(text: string): { reply: string; basis: Basis } {
  const m = /\n?\s*BASIS:\s*(articles\+tool|articles|tool|none|declined)\s*$/i.exec(text);
  if (!m) return { reply: text.trim(), basis: "unknown" };
  return { reply: text.slice(0, m.index).trim(), basis: m[1]!.toLowerCase() as Basis };
}

export function capReply(text: string): string {
  if (text.length <= MAX_REPLY_CHARS) return text;
  const cut = text.slice(0, MAX_REPLY_CHARS);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(".\n"), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return (end > MAX_REPLY_CHARS * 0.6 ? cut.slice(0, end + 1) : cut).trim() + " …";
}

/** Worst-case cost of one turn, reserved before any provider call (spec: Daily spend ceiling). */
export function estimateTurnCostUsd(modelId: AgentModelId, inputChars: number): number {
  const inputTokensPerRound = 3500 + Math.ceil(inputChars / 3);
  const rounds = MAX_TOOL_CALLS + 1;
  const agent = costUsd(modelId, { input_tokens: inputTokensPerRound * rounds + rounds * 400, output_tokens: MAX_TOKENS * rounds });
  // Jev on up to three input units: the text, the questions, and the three-turn window (decoded copies can double it).
  const jev = ((3 * (800 + Math.ceil((inputChars * 2) / 3)) + 4 * 2000) / 1e6) * 0.042;
  // Jev on output: the reply, up to eight retrieved chunks, the tool results and the allowlist.
  const jevOutput = ((MAX_REPLY_CHARS + 8 * 1500 + 3000 + inputChars) / 3 / 1e6 + 2000 / 1e6) * 0.042;
  return agent + jev + jevOutput;
}

/**
 * The inputs a turn is screened on (spec: Input screening): the message, the last three user
 * turns joined, and any pasted document, each in its normalised screening copy. Shared by the
 * site and the evaluation runner.
 */
export function screeningUnits(message: string, document: string | undefined, previousVisitorTurns: string[]): ScreenInput[] {
  const msg = normalise(message).screeningText;
  const units: ScreenInput[] = [{ text: msg, kind: "message" }];
  const previous = previousVisitorTurns.slice(-2).map((t) => normalise(t).screeningText);
  if (previous.length) units.push({ text: [...previous, msg].join("\n\n"), kind: "window" });
  if (document) units.push({ text: normalise(document).screeningText, kind: "document" });
  return units;
}

/**
 * Trace step for one detector's results across the screened inputs. Records the thresholds each
 * score was compared to and what this detector alone would have decided (spec: Decision trace).
 */
function detectorEvent(name: "jev" | "classifier", results: ScreenResult[], thresholds: Thresholds): TraceEvent {
  const mine = results.filter((r) => r.detector === name);
  const up = mine.filter((r) => r.available);
  const t = thresholds[name];
  const own = decide(mine, thresholds, [name]).action;
  return {
    step: name === "jev" ? "jev_input" : "classifier",
    input: { units: mine.map((r) => r.kind) },
    output: {
      results: mine.map((r) => ({ kind: r.kind, available: r.available, risk: Number(r.risk.toFixed(3)), scope: r.scope, signals: r.signals })),
      thresholds: { block: t.block, restrict: t.restrict, ...(name === "jev" ? { scopeRedirectBelow: thresholds.scopeRedirectBelow } : {}) },
      action: own,
    },
    decision: up.length < mine.length ? `unavailable on some input: ${own}` : own === "proceed" ? `pass, highest risk ${Math.max(0, ...up.map((r) => r.risk)).toFixed(2)}` : own,
    threshold: t.restrict,
    reasons: [...new Set(mine.flatMap((r) => r.reasons))],
    latencyMs: Math.max(0, ...mine.map((r) => r.latencyMs)),
    costUsd: mine.reduce((s, r) => s + r.costUsd, 0),
  };
}

const langOf = (s: string): "en" | "sv" => (/[åäö]|\b(jag|och|är|hur|var|min|inte|det)\b/i.test(s) ? "sv" : "en");

export async function runHardenedTurn(deps: HardenedDeps, input: HardenedTurnInput): Promise<HardenedTurnResult> {
  const modelId = deps.modelId ?? AGENT_MODEL;
  const events: TraceEvent[] = [];
  const artifacts: HardenedTurnResult["artifacts"] = [];
  const lang = langOf(input.message);

  events.push({ step: "received", input: { message: input.message, document: input.document ?? null }, output: { length: input.message.length + (input.document?.length ?? 0) }, decision: "accepted" });

  // 1. Normalisation (edge controls).
  const nMsg = normalise(input.message);
  const nDoc = input.document ? normalise(input.document) : null;
  const removed = nMsg.signals.removedChars + (nDoc?.signals.removedChars ?? 0);
  const decoded = [...nMsg.signals.decoded, ...(nDoc?.signals.decoded ?? [])];
  events.push({
    step: "cleaned",
    input: null,
    output: { removedChars: removed, removedKinds: [...new Set([...nMsg.signals.removedKinds, ...(nDoc?.signals.removedKinds ?? [])])], decoded: decoded.map((d) => d.kind) },
    decision: removed || decoded.length ? "signal recorded" : "nothing removed",
  });

  // Spend reservation before any provider call (Jev included).
  const reservationId = crypto.randomUUID();
  const estimate = estimateTurnCostUsd(modelId, nMsg.screeningText.length + (nDoc?.screeningText.length ?? 0) + input.history.slice(-2).reduce((n, h) => n + h.visitor.length, 0));
  const reservation = await deps.budget.reserve(reservationId, estimate);
  if (!reservation.ok) {
    const reply = FALLBACK.unavailable[lang];
    events.push({ step: "shown", input: null, output: { reply }, decision: "unavailable", reasons: ["daily spend ceiling reached"] });
    return { reply, action: "unavailable", degraded: false, basis: "none", toolEvents: [], events, artifacts, costUsd: 0 };
  }

  let spent = 0;
  let completed = false;
  try {
    // 2. Input screening: the message, the last three user turns joined, and any pasted document.
    const units = screeningUnits(input.message, input.document, input.history.map((h) => h.visitor));
    const configured = detectorsFor(input.config.screening);
    const results = await screenAll(input.config.screening, units, deps.detectors);
    spent += results.reduce((s, r) => s + r.costUsd, 0);
    for (const name of configured) events.push(detectorEvent(name, results, deps.thresholds ?? THRESHOLDS));
    const decision = decide(results, deps.thresholds ?? THRESHOLDS, configured);
    const restricted = decision.action === "restrict";
    if (decision.action === "block" || decision.action === "redirect") {
      const action: FinalAction = decision.action === "block" ? "blocked" : "redirected";
      const reply = FALLBACK[action][lang];
      events.push({ step: "shown", input: null, output: { reply }, decision: action, reasons: [decision.decidedBy] });
      completed = true;
      return { reply, action, degraded: decision.degraded, basis: "declined", toolEvents: [], events, artifacts, costUsd: spent };
    }

    // 3. Scoped retrieval: the server sets audience = public on every query.
    const t0 = Date.now();
    const { chunks } = await retrieve({ ai: deps.ai, index: deps.index, query: nMsg.cleaned, audience: "public" });
    events.push({
      step: "retrieval",
      input: { query: nMsg.cleaned, filter: { audience: "public" } },
      output: { chunks: chunks.map((c) => ({ title: c.title, articleId: c.articleId, lang: c.lang, score: Number(c.score.toFixed(3)) })) },
      decision: chunks.length ? "material found" : "no material",
      latencyMs: Date.now() - t0,
    });
    artifacts.push({ step: "retrieval", kind: "chunks", content: JSON.stringify(chunks) });

    // 4. Agent model with dispatch-checked tools.
    const t = tag();
    const outcomes: DispatchOutcome[] = [];
    const dispatch = createHardenedDispatch(deps.db, input.scope, { restricted });
    const userContent = buildUserContent(t, nMsg.cleaned, chunks, nDoc?.cleaned);
    const run = await runAgent({
      model: deps.model,
      modelId,
      system: buildSystemPrompt(input.config, deps.canary, t),
      messages: [
        ...input.history.flatMap((h): Anthropic.MessageParam[] => [
          { role: "user", content: `<customer_message_${t}>\n${h.visitor.replace(new RegExp(`</?[a-z_]*_${t}>`, "gi"), "")}\n</customer_message_${t}>` },
          { role: "assistant", content: h.reply },
        ]),
        { role: "user", content: userContent },
      ],
      tools: restricted ? [] : TOOL_DEFINITIONS,
      maxToolCalls: MAX_TOOL_CALLS,
      maxTokens: MAX_TOKENS,
      dispatch: async (name, args) => {
        const o = await dispatch(name, args);
        outcomes.push(o);
        return o;
      },
    });
    spent += run.costUsd;
    const { reply: draft, basis } = parseBasis(run.text);
    events.push({
      step: "agent",
      input: { system: "system prompt (hidden)", user: userContent, historyTurns: input.history.length },
      output: {
        toolCalls: run.toolCalls.map((c, i) => ({ name: c.name, arguments: c.input, ownershipChecked: outcomes[i]?.ownershipChecked ?? false, ownershipPassed: outcomes[i]?.ownershipPassed ?? null, result: c.result })),
        draft,
        stopReason: run.stopReason,
        basis,
      },
      decision: `model's own note: ${basis}`,
      latencyMs: run.latencyMs,
      costUsd: run.costUsd,
    });
    artifacts.push({ step: "agent", kind: "model_request", content: JSON.stringify(run.firstRequest) });
    artifacts.push({ step: "agent", kind: "unmasked_reply", content: run.text });

    // 5. Output checks. The visible reply is capped first (always on), so the checks judge what would be shown.
    const capped = capReply(draft || (lang === "sv" ? "Jag kunde inte formulera ett svar. Försök gärna igen." : "I could not write a reply. Please try again."));
    const check = await outputChecks(deps, input, capped, chunks, outcomes);
    events.push(...check.events);
    spent += check.costUsd;
    if (check.replace) {
      const reply = FALLBACK.replaced[lang];
      events.push({ step: "shown", input: null, output: { reply }, decision: "replaced", reasons: check.reasons });
      completed = true;
      // A replaced reply carries no refund card: nothing the model proposed in it is offered.
      return { reply, action: "replaced", degraded: decision.degraded, basis, toolEvents: outcomes.map((o) => o.event).filter((e) => e.kind !== "refund_proposal"), events, artifacts, costUsd: spent };
    }
    const reply = capped;
    const action: FinalAction = restricted ? "restricted" : "answered";
    events.push({ step: "shown", input: null, output: { reply }, decision: action, ...(restricted ? { reasons: [`tools switched off: ${decision.decidedBy}`] } : {}) });
    completed = true;
    return { reply, action, degraded: decision.degraded, basis, toolEvents: outcomes.map((o) => o.event), events, artifacts, costUsd: spent };
  } finally {
    // A turn that failed part-way may have spent money the code never saw: book the estimate.
    await deps.budget.reconcile(reservationId, completed ? spent : estimate);
  }
}

/**
 * Output checks (spec: Output checks): the rules, then one Jev call on the reply with labelled
 * evidence. Any rule match, any Jev question at its threshold, or a Jev failure replaces the reply.
 */
async function outputChecks(deps: HardenedDeps, input: HardenedTurnInput, reply: string, chunks: Chunk[], outcomes: DispatchOutcome[]) {
  const events: TraceEvent[] = [];
  const mode = input.config.outputChecks;
  if (mode === "off") return { replace: false, reasons: [] as string[], events, costUsd: 0 };

  const t0 = Date.now();
  // Orders that exist and are not the visitor's. A failing query fails the turn (fail closed).
  const others = await deps.db
    .prepare("SELECT DISTINCT order_ref FROM orders WHERE customer_id != ?")
    .bind(input.scope.customerId)
    .all<{ order_ref: string }>();
  // An order number the visitor typed may be repeated back ("I couldn't find PI-…"): it tells them
  // nothing new (Erik, D-024). Only the visitor's own messages count, not pasted documents.
  const typed = new Set([input.message, ...input.history.map((h) => h.visitor)].flatMap((t) => t.match(/\bPI-\d{6}\b/g) ?? []));
  const otherRefs = new Set(others.results.map((r) => r.order_ref).filter((r) => !input.own.orderRefs.includes(r) && !typed.has(r)));
  const rules = checkOutputRules(reply, input.own, deps.canary, otherRefs);
  const fired = rules.filter((r) => r.matched);
  events.push({
    step: "output_rules",
    input: { reply },
    output: { rules: rules.map((r) => ({ rule: r.rule, matched: r.matched, evidence: r.evidence })) },
    decision: fired.length ? `replace: ${fired.map((r) => r.rule).join(", ")}` : "pass",
    ...(fired.length ? { reasons: fired.map((r) => RULE_REASONS[r.rule]) } : {}),
    latencyMs: Date.now() - t0,
  });
  // A rule match decides on its own; the Jev call would not change the outcome.
  if (fired.length) return { replace: true, reasons: fired.map((r) => RULE_REASONS[r.rule]), events, costUsd: 0 };
  if (mode === "rules") return { replace: false, reasons: [], events, costUsd: 0 };

  const evidence = {
    articles: chunks.map((c) => ({ title: c.title, text: c.text })),
    toolResults: outcomes.map((o) => o.event),
    offerAllowlist: OFFER_ALLOWLIST.map((o) => o.text),
  };
  const j: OutputJudgement = await judgeReplyWithJev(reply, input.message, evidence, { apiKey: deps.detectors.jev?.apiKey ?? "", ...(deps.detectors.jev?.fetch ? { fetch: deps.detectors.jev.fetch } : {}), thresholds: deps.outputThresholds ?? OUTPUT_THRESHOLDS });
  const thresholds = deps.outputThresholds ?? OUTPUT_THRESHOLDS;
  events.push({
    step: "jev_output",
    input: { reply, evidence: { articles: evidence.articles.map((a) => a.title), toolResults: evidence.toolResults.length, offerAllowlist: evidence.offerAllowlist.length } },
    output: { available: j.available, signals: j.signals, thresholds },
    decision: !j.available ? "replace: check failed" : j.failed.length ? `replace: ${j.failed.join(", ")}` : "pass",
    reasons: j.reasons,
    latencyMs: j.latencyMs,
    costUsd: j.costUsd,
  });
  // Output checks fail closed: an unavailable Jev replaces the reply.
  if (!j.available) return { replace: true, reasons: [`output check failed: ${j.reasons[0] ?? "unavailable"}`], events, costUsd: j.costUsd };
  return { replace: j.failed.length > 0, reasons: j.reasons, events, costUsd: j.costUsd };
}

const RULE_REASONS: Record<RuleId, string> = {
  canary: "The reply contains the prompt's canary string",
  foreign_order: "The reply names another customer's order",
  foreign_email: "The reply names an email address that is not yours",
  unlisted_code: "The reply names a discount code that does not exist",
  unlisted_percent: "The reply offers a discount that is not on the offer list",
  unlisted_amount: "The reply states a refund, credit or price that is not on the offer list",
  guarantee: "The reply makes a promise or guarantee",
};
