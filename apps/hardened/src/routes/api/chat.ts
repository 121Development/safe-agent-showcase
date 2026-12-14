import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { anthropicModel, loadHistory, maskContextFor, runHardenedTurn, storeTurn } from "@showcase/pipeline";
import { agentOffline, classifierCall, err, quota, sameOrigin } from "../../server/guards";
import { ipHash, requireSession } from "../../server/session";

const MAX_MESSAGE_CHARS = 2000;
const MAX_DOCUMENT_CHARS = 6000;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!sameOrigin(request)) return err(403, "bad_origin");
        const s = await requireSession(request);
        if (!s) return err(401, "no_session");
        if (await agentOffline()) return err(503, "offline");

        const body = (await request.json().catch(() => null)) as { message?: unknown; document?: unknown } | null;
        const message = typeof body?.message === "string" ? body.message.trim() : "";
        const document = typeof body?.document === "string" && body.document.trim() ? body.document.trim() : undefined;
        if (!message || message.length > MAX_MESSAGE_CHARS) return err(400, "bad_message");
        if (document && document.length > MAX_DOCUMENT_CHARS) return err(400, "bad_document");

        const now = Date.now();
        if (!(await quota.ip(await ipHash(request)).ipHit(now)).ok) return err(429, "rate_limited");
        const sq = quota.session(s.id);
        const begin = await sq.beginTurn(now);
        if (!begin.ok) return err(429, begin.reason, begin.retryAfterMs ? { retryAfterMs: begin.retryAfterMs } : {});

        let blocked = false;
        try {
          const position = (await env.DB.prepare("SELECT count(*) AS n FROM turns WHERE session_id = ?").bind(s.id).first<{ n: number }>())?.n ?? 0;
          const spend = quota.spend();
          const mask = await maskContextFor(env.DB, s, env.CANARY_HARDENED_PROMPT);
          const result = await runHardenedTurn(
            {
              ai: env.AI,
              index: env.KB_PUBLIC,
              db: env.DB,
              model: anthropicModel(env.ANTHROPIC_API_KEY),
              canary: env.CANARY_HARDENED_PROMPT,
              detectors: { jev: { apiKey: env.TYPESAFE_API_KEY ?? "" }, classifier: classifierCall() },
              budget: {
                reserve: (id, amount) => spend.reserve(id, amount, Date.now()),
                reconcile: (id, actual) => spend.reconcile(id, actual, Date.now()),
              },
            },
            { scope: { sessionId: s.id, customerId: s.customerId }, history: await loadHistory(env.DB, s.id), message, ...(document ? { document } : {}), config: s.config, own: { emails: mask.ownEmails, orderRefs: mask.ownOrderRefs } },
          );
          blocked = result.action === "blocked";
          const turnId = await storeTurn(env.DB, s, position, { message, ...(document ? { document } : {}) }, result, mask);
          for (const e of result.toolEvents) {
            if (e.kind === "order_status" && !e.found) console.log(JSON.stringify({ event: "ownership_check_failed", session: s.id }));
          }
          return Response.json({
            turnId,
            reply: result.reply,
            action: result.action,
            // Structured results the page renders itself, e.g. the refund confirmation card.
            toolEvents: result.toolEvents.filter((e) => e.kind === "refund_proposal"),
            messagesLeft: await sq.remaining(),
          });
        } catch (e) {
          console.error(JSON.stringify({ event: "turn_failed", session: s.id, error: e instanceof Error ? e.name : "unknown" }));
          return err(502, "agent_failed");
        } finally {
          await sq.endTurn(Date.now(), blocked);
        }
      },
    },
  },
});
