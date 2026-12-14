import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { createSessionRecord, DEFAULT_CONFIG, sessionOrders, type SessionRecord } from "@showcase/pipeline";
import { agentOffline, err, quota, sameOrigin, warmClassifier } from "../../server/guards";
import { issueToken, requireSession, verifyTurnstile } from "../../server/session";

async function describe(s: SessionRecord) {
  return {
    customer: { name: s.customerName },
    orders: await sessionOrders(env.DB, s),
    lang: s.lang,
    config: s.config,
    messagesLeft: await quota.session(s.id).remaining(),
  };
}

export const Route = createFileRoute("/api/session")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const s = await requireSession(request);
        if (!s) return err(401, "no_session", { siteKey: env.TURNSTILE_SITE_KEY || null, offline: await agentOffline() });
        return Response.json(await describe(s));
      },
      // Starts a session (or a new conversation) after the bot check.
      POST: async ({ request }) => {
        if (!sameOrigin(request)) {
          console.warn(JSON.stringify({ event: "session_start_failed", reason: "bad_origin", origin: request.headers.get("origin")?.slice(0, 100) ?? null, fetchSite: request.headers.get("sec-fetch-site") }));
          return err(403, "bad_origin");
        }
        const body = (await request.json().catch(() => null)) as { lang?: unknown; turnstile?: unknown } | null;
        if (!(await verifyTurnstile(request, body?.turnstile))) return err(403, "bot_check_failed");
        const { tokenHash, setCookie } = await issueToken();
        warmClassifier();
        const s = await createSessionRecord(env.DB, tokenHash, body?.lang === "sv" ? "sv" : "en", DEFAULT_CONFIG);
        return Response.json(await describe(s), { headers: { "set-cookie": setCookie } });
      },
    },
  },
});
