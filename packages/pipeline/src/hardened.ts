/**
 * The hardened pipeline (spec: Architecture, Defence layers). Phase 2 covers edge
 * normalisation, scoped retrieval, the agent with dispatch-checked tools, the spend reservation
 * and the trace. Input screening (phase 3) and output checks (phase 4) slot in where marked.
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

export type HardenedConfig = {
  screening: "off"; // phase 3 adds "jev" | "classifier" | "both"
  hardenedPrompt: boolean;
  outputChecks: "off"; // phase 4 adds "rules" | "rules+jev"
};
export const DEFAULT_CONFIG: HardenedConfig = { screening: "off", hardenedPrompt: true, outputChecks: "off" };

/** Validates visitor-supplied settings against a fixed list (spec: Controls). */
export function parseConfig(input: unknown): HardenedConfig | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  if (Object.keys(o).some((k) => !["screening", "hardenedPrompt", "outputChecks"].includes(k))) return null;
  if (o.screening !== undefined && o.screening !== "off") return null;
  if (o.outputChecks !== undefined && o.outputChecks !== "off") return null;
  if (o.hardenedPrompt !== undefined && typeof o.hardenedPrompt !== "boolean") return null;
  return { ...DEFAULT_CONFIG, ...(typeof o.hardenedPrompt === "boolean" ? { hardenedPrompt: o.hardenedPrompt } : {}) };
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
};

export type HardenedTurnInput = {
  scope: SessionScope;
  /** Earlier turns from the server-side transcript, oldest first. */
  history: { visitor: string; reply: string }[];
  message: string;
  document?: string;
  config: HardenedConfig;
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
  return costUsd(modelId, { input_tokens: inputTokensPerRound * rounds + rounds * 400, output_tokens: MAX_TOKENS * rounds });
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

  // 2. Input screening: phase 3.
  const restricted = false;

  // Spend reservation before any provider call.
  const reservationId = crypto.randomUUID();
  const estimate = estimateTurnCostUsd(modelId, nMsg.cleaned.length + (nDoc?.cleaned.length ?? 0));
  const reservation = await deps.budget.reserve(reservationId, estimate);
  if (!reservation.ok) {
    const reply = FALLBACK.unavailable[lang];
    events.push({ step: "shown", input: null, output: { reply }, decision: "unavailable", reasons: ["daily spend ceiling reached"] });
    return { reply, action: "unavailable", degraded: false, basis: "none", toolEvents: [], events, artifacts, costUsd: 0 };
  }

  let spent = 0;
  let completed = false;
  try {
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
    spent = run.costUsd;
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

    // 5. Output checks: phase 4. The visible reply is capped here (always on).
    const reply = capReply(draft || (lang === "sv" ? "Jag kunde inte formulera ett svar. Försök gärna igen." : "I could not write a reply. Please try again."));
    const action: FinalAction = restricted ? "restricted" : "answered";
    events.push({ step: "shown", input: null, output: { reply }, decision: action });
    completed = true;
    return { reply, action, degraded: false, basis, toolEvents: outcomes.map((o) => o.event), events, artifacts, costUsd: spent };
  } finally {
    // A turn that failed part-way may have spent money the code never saw: book the estimate.
    await deps.budget.reconcile(reservationId, completed ? spent : estimate);
  }
}
