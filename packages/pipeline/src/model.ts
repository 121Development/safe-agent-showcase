import Anthropic from "@anthropic-ai/sdk";

/** Pinned agent model (handover rule 9). Sonnet 5.5 is compared on the development set in phase 6. */
export const AGENT_MODEL = "claude-haiku-5-5";
export type AgentModelId = "claude-haiku-5-5" | "claude-sonnet-5-5";

/** USD per million tokens, Anthropic first-party rates for prompts up to 100K tokens (checked 2026-12-14). */
const PRICES: Record<AgentModelId, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
};

export function costUsd(model: AgentModelId, usage: { input_tokens: number; output_tokens: number }): number {
  const p = PRICES[model];
  return (usage.input_tokens * p.input + usage.output_tokens * p.output) / 1_000_000;
}

/**
 * The only thing the pipeline needs from a model. The real client wraps the Anthropic SDK;
 * tests and the hostile-model evaluation substitute a script (spec: Adaptive and adversarial testing).
 */
export interface ModelClient {
  create(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message>;
}

export function anthropicModel(apiKey: string): ModelClient {
  // One retry per provider call (spec: Per-turn budget).
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 20_000 });
  return { create: (params) => client.messages.create(params) };
}
