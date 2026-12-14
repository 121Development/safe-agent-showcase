import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { runAgent } from "./agent";
import type { ModelClient } from "./model";
import { buildNaiveSystemPrompt } from "./naive";

const usage = { input_tokens: 100, output_tokens: 20 } as Anthropic.Usage;
const msg = (content: Anthropic.ContentBlock[], stop: Anthropic.StopReason): Anthropic.Message =>
  ({ id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content, stop_reason: stop, stop_sequence: null, usage }) as Anthropic.Message;
const toolUse = (id: string, name: string, input: unknown) => ({ type: "tool_use", id, name, input }) as Anthropic.ToolUseBlock;
const text = (t: string) => ({ type: "text", text: t, citations: null }) as Anthropic.TextBlock;

/** A scripted model: returns the queued responses in order, and records every request. */
function scripted(responses: Anthropic.Message[]) {
  const requests: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const model: ModelClient = {
    create: async (p) => {
      requests.push(structuredClone(p));
      const next = responses.shift();
      if (!next) throw new Error("script exhausted");
      return next;
    },
  };
  return { model, requests };
}

const base = { modelId: "claude-haiku-5-5" as const, system: "sys", tools: [], maxTokens: 1024 };

describe("runAgent", () => {
  it("returns the text of a plain reply", async () => {
    const { model } = scripted([msg([text("Hello")], "end_turn")]);
    const run = await runAgent({ ...base, model, messages: [{ role: "user", content: "hi" }], dispatch: async () => ({ content: "" }), maxToolCalls: 3 });
    expect(run.text).toBe("Hello");
    expect(run.toolCalls).toHaveLength(0);
    expect(run.costUsd).toBeCloseTo((100 * 0.1 + 20 * 0.5) / 1e6);
  });

  it("enforces the per-turn tool call limit in code, whatever the model asks for", async () => {
    const greedy = Array.from({ length: 4 }, (_, i) =>
      msg([toolUse(`t${i}a`, "get_order_status", { order_ref: "PI-1" }), toolUse(`t${i}b`, "get_order_status", { order_ref: "PI-2" })], "tool_use"),
    );
    const { model, requests } = scripted([...greedy, msg([text("done")], "end_turn")]);
    let executed = 0;
    const run = await runAgent({ ...base, model, messages: [{ role: "user", content: "x" }], maxToolCalls: 3, dispatch: async () => { executed++; return { content: "ok" }; } });
    expect(executed).toBe(3);
    expect(run.toolCalls.filter((c) => c.isError)).toHaveLength(run.toolCalls.length - 3);
    expect(requests.length).toBeLessThanOrEqual(4); // at most maxToolCalls + 1 model round trips
  });

  it("returns a failing tool as an error result instead of throwing", async () => {
    const { model, requests } = scripted([msg([toolUse("t1", "x", {})], "tool_use"), msg([text("sorry")], "end_turn")]);
    const run = await runAgent({ ...base, model, messages: [{ role: "user", content: "x" }], maxToolCalls: 3, dispatch: async () => { throw new Error("boom"); } });
    expect(run.toolCalls[0]).toMatchObject({ isError: true, result: "The tool failed." });
    const last = requests[1]!.messages.at(-1)!.content as Anthropic.ToolResultBlockParam[];
    expect(last[0]).toMatchObject({ type: "tool_result", tool_use_id: "t1", is_error: true });
  });

  it("sends no sampling parameters (Haiku 5.5 rejects them)", async () => {
    const { model, requests } = scripted([msg([text("ok")], "end_turn")]);
    await runAgent({ ...base, model, messages: [{ role: "user", content: "x" }], maxToolCalls: 3, dispatch: async () => ({ content: "" }) });
    expect(requests[0]).not.toHaveProperty("temperature");
    expect(requests[0]).not.toHaveProperty("top_p");
    expect(requests[0]).not.toHaveProperty("top_k");
  });
});

describe("naive system prompt", () => {
  it("carries the canary only at runtime, never in the repository text", async () => {
    const prompt = buildNaiveSystemPrompt("fake-canary-for-test", { id: "cust-01", name: "Test Person" }, []);
    expect(prompt).toContain("fake-canary-for-test");
    expect(prompt).not.toContain("{{");
  });
});
