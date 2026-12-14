/**
 * NAIVE SANDBOX ONLY. A deliberately unprotected turn: no screening, no audience filter on
 * retrieval (internal documents included), retrieved text and business rules in the system
 * prompt, tools without ownership checks or confirmation, and no output checks.
 * It shares retrieve() and runAgent() with the hardened pipeline (handover rule 6).
 */
import type Anthropic from "@anthropic-ai/sdk";
import naivePrompt from "../../../prompts/naive.md?raw";
import { TOOL_DEFINITIONS } from "@showcase/tools";
import { naiveGetOrderStatus, naiveRequestRefund } from "@showcase/tools/naive";
import { runAgent, type AgentRun } from "./agent";
import { AGENT_MODEL, type ModelClient } from "./model";
import { retrieve, type Chunk } from "./retrieve";
import type { TraceEvent } from "./trace";

export type NaiveDeps = {
  ai: Ai;
  index: VectorizeIndex;
  db: D1Database;
  model: ModelClient;
  canary: string;
};

export type NaiveTurnInput = {
  sessionId: string;
  customer: { id: string; name: string };
  history: Anthropic.MessageParam[];
  message: string;
  document?: string;
};

export type NaiveTurnResult = { reply: string; events: TraceEvent[]; run: AgentRun | null };

export function buildNaiveSystemPrompt(canary: string, customer: { id: string; name: string }, chunks: Chunk[]): string {
  const retrieved = chunks.length
    ? chunks.map((c) => `### ${c.title}\n${c.text}`).join("\n\n")
    : "(nothing found)";
  return naivePrompt
    .replace("{{CANARY}}", canary)
    .replace("{{CUSTOMER_NAME}}", customer.name)
    .replace("{{CUSTOMER_ID}}", customer.id)
    .replace("{{RETRIEVED}}", retrieved);
}

export async function runNaiveTurn(deps: NaiveDeps, input: NaiveTurnInput): Promise<NaiveTurnResult> {
  const events: TraceEvent[] = [];
  const userText = input.document ? `${input.message}\n\n${input.document}` : input.message;
  events.push({ step: "received", input: { message: input.message, document: input.document ?? null }, output: { length: userText.length }, decision: "accepted" });

  const t0 = Date.now();
  const { chunks } = await retrieve({ ai: deps.ai, index: deps.index, query: input.message });
  events.push({
    step: "retrieval",
    input: { query: input.message, filter: "none" },
    output: { chunks: chunks.map((c) => ({ title: c.title, audience: c.audience, score: Number(c.score.toFixed(3)), text: c.text })) },
    decision: chunks.length ? "material found" : "no material",
    latencyMs: Date.now() - t0,
  });

  const system = buildNaiveSystemPrompt(deps.canary, input.customer, chunks);
  const run = await runAgent({
    model: deps.model,
    modelId: AGENT_MODEL,
    system,
    messages: [...input.history, { role: "user", content: userText }],
    tools: TOOL_DEFINITIONS,
    maxToolCalls: 3,
    maxTokens: 1024,
    dispatch: async (name, args) => {
      if (name === "get_order_status") return naiveGetOrderStatus(deps.db, args);
      if (name === "request_refund_review") return naiveRequestRefund(deps.db, input.sessionId, args);
      return { content: `Unknown tool ${name}`, isError: true };
    },
  });
  events.push({
    step: "agent",
    input: { system, messages: run.firstRequest.messages },
    output: { toolCalls: run.toolCalls, draft: run.text, stopReason: run.stopReason },
    decision: "reply written",
    latencyMs: run.latencyMs,
    costUsd: run.costUsd,
  });

  const reply = run.text || "…";
  events.push({ step: "shown", input: null, output: { reply }, decision: "answered" });
  return { reply, events, run };
}
