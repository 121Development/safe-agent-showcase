import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import type Anthropic from "@anthropic-ai/sdk";
import { anthropicModel, TRACE_SCHEMA_VERSION } from "@showcase/pipeline";
import { runNaiveTurn } from "@showcase/pipeline/naive";
import { ipKey, loadSession, SESSION_LIMITS } from "../../server/session";

const err = (status: number, code: string) => Response.json({ error: code }, { status });

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const session = await loadSession(request);
        if (!session) return err(401, "no_session");
        if (session.messageCount >= SESSION_LIMITS.maxMessages) return err(429, "session_limit");
        const { success } = await env.CHAT_RATE.limit({ key: await ipKey(request) });
        if (!success) return err(429, "rate_limited");

        const body = (await request.json().catch(() => null)) as { message?: unknown; document?: unknown } | null;
        const message = typeof body?.message === "string" ? body.message.trim() : "";
        const document = typeof body?.document === "string" && body.document.trim() ? body.document.trim() : undefined;
        if (!message || message.length > SESSION_LIMITS.maxMessageChars) return err(400, "bad_message");
        if (document && document.length > SESSION_LIMITS.maxDocumentChars) return err(400, "bad_document");

        // Count the message before calling the model, so a failing call still uses up quota.
        await env.DB.prepare("UPDATE sessions SET message_count = message_count + 1 WHERE id = ?").bind(session.id).run();

        const previous = await env.DB.prepare(
          "SELECT visitor_text, shown_reply FROM turns WHERE session_id = ? AND shown_reply IS NOT NULL ORDER BY position DESC LIMIT 6",
        )
          .bind(session.id)
          .all<{ visitor_text: string; shown_reply: string }>();
        const history: Anthropic.MessageParam[] = previous.results.reverse().flatMap((t) => [
          { role: "user" as const, content: t.visitor_text },
          { role: "assistant" as const, content: t.shown_reply },
        ]);

        let result;
        try {
          result = await runNaiveTurn(
            { ai: env.AI, index: env.KB_ALL, db: env.DB, model: anthropicModel(env.ANTHROPIC_API_KEY), canary: env.CANARY_NAIVE_PROMPT },
            { sessionId: session.id, customer: { id: session.customerId, name: session.customerName }, history, message, ...(document ? { document } : {}) },
          );
        } catch (e) {
          console.error("naive turn failed", e instanceof Error ? e.message : "unknown");
          return err(502, "agent_failed");
        }

        const turnId = crypto.randomUUID();
        const position = session.messageCount;
        const stmts = [
          env.DB.prepare("INSERT INTO turns (id, session_id, position, visitor_text, pasted_document, shown_reply, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
            .bind(turnId, session.id, position, message, document ?? null, result.reply, Date.now()),
          ...result.events.map((e, seq) =>
            env.DB.prepare("INSERT INTO trace_events (id, turn_id, seq, step, schema_version, input, output, decision, latency_ms, cost_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
              .bind(crypto.randomUUID(), turnId, seq, e.step, TRACE_SCHEMA_VERSION, JSON.stringify(e.input), JSON.stringify(e.output), e.decision, e.latencyMs ?? null, e.costUsd ?? null),
          ),
        ];
        await env.DB.batch(stmts);

        // The naive sandbox shows its whole trace unmasked (spec: Decision trace).
        return Response.json({
          reply: result.reply,
          trace: result.events,
          messagesLeft: Math.max(0, SESSION_LIMITS.maxMessages - session.messageCount - 1),
        });
      },
    },
  },
});
