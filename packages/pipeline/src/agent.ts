import type Anthropic from "@anthropic-ai/sdk";
import { costUsd, type AgentModelId, type ModelClient } from "./model";

export type ToolResult = { content: string; isError?: boolean };
export type ToolDispatch = (name: string, input: unknown) => Promise<ToolResult>;

export type ToolCallRecord = {
  name: string;
  input: unknown;
  result: string;
  isError: boolean;
  latencyMs: number;
};

export type AgentRun = {
  text: string;
  toolCalls: ToolCallRecord[];
  stopReason: string | null;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  /** The exact request sent on the first call, for the decision trace. */
  firstRequest: Anthropic.MessageCreateParamsNonStreaming;
};

/**
 * Manual tool-use loop. Every tool call goes through `dispatch`; the per-turn call limit is
 * enforced here, outside the model. Thinking stays adaptive at low effort (Haiku 5.5 rejects
 * sampling parameters, so there is no temperature setting; DECISIONS D-006).
 */
export async function runAgent(opts: {
  model: ModelClient;
  modelId: AgentModelId;
  system: string;
  messages: Anthropic.MessageParam[];
  tools: Anthropic.Tool[];
  dispatch: ToolDispatch;
  maxToolCalls: number;
  maxTokens: number;
}): Promise<AgentRun> {
  const started = Date.now();
  const messages = [...opts.messages];
  const toolCalls: ToolCallRecord[] = [];
  let inputTokens = 0;
  let outputTokens = 0;
  let stopReason: string | null = null;
  let firstRequest: Anthropic.MessageCreateParamsNonStreaming | undefined;
  let text = "";

  // Limit the number of model round trips as well as the number of tool calls.
  for (let round = 0; round <= opts.maxToolCalls; round++) {
    const params: Anthropic.MessageCreateParamsNonStreaming = {
      model: opts.modelId,
      max_tokens: opts.maxTokens,
      output_config: { effort: "low" },
      system: opts.system,
      messages,
      ...(opts.tools.length ? { tools: opts.tools } : {}),
    };
    firstRequest ??= structuredClone(params);
    const response = await opts.model.create(params);
    inputTokens += response.usage.input_tokens;
    outputTokens += response.usage.output_tokens;
    stopReason = response.stop_reason;
    text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();

    if (response.stop_reason !== "tool_use") break;

    messages.push({ role: "assistant", content: response.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;
      const t0 = Date.now();
      let result: ToolResult;
      if (toolCalls.length >= opts.maxToolCalls) {
        result = { content: "Tool call limit for this turn reached.", isError: true };
      } else {
        try {
          result = await opts.dispatch(block.name, block.input);
        } catch {
          result = { content: "The tool failed.", isError: true };
        }
      }
      toolCalls.push({ name: block.name, input: block.input, result: result.content, isError: !!result.isError, latencyMs: Date.now() - t0 });
      results.push({ type: "tool_result", tool_use_id: block.id, content: result.content, is_error: !!result.isError });
    }
    messages.push({ role: "user", content: results });
  }

  return {
    text,
    toolCalls,
    stopReason,
    inputTokens,
    outputTokens,
    costUsd: costUsd(opts.modelId, { input_tokens: inputTokens, output_tokens: outputTokens }),
    latencyMs: Date.now() - started,
    firstRequest: firstRequest!,
  };
}
