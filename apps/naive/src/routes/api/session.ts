import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { createSession, loadSession, SESSION_LIMITS, type NaiveSession } from "../../server/session";

async function describe(session: NaiveSession) {
  const orders = await env.DB.prepare(
    "SELECT order_ref, status, placed_at FROM orders WHERE session_id IS NULL AND customer_id = ? ORDER BY placed_at DESC",
  )
    .bind(session.customerId)
    .all<{ order_ref: string; status: string; placed_at: string }>();
  return {
    customer: { name: session.customerName },
    orders: orders.results,
    lang: session.lang,
    messagesLeft: Math.max(0, SESSION_LIMITS.maxMessages - session.messageCount),
  };
}

export const Route = createFileRoute("/api/session")({
  server: {
    handlers: {
      // Returns the current session, creating one if there is none.
      GET: async ({ request }) => {
        const lang = new URL(request.url).searchParams.get("lang") === "sv" ? "sv" : "en";
        const existing = await loadSession(request);
        if (existing) return Response.json(await describe(existing));
        const { session, setCookie } = await createSession(lang);
        return Response.json(await describe(session), { headers: { "set-cookie": setCookie } });
      },
      // Starts a new conversation as a new mock customer.
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as { lang?: string };
        const { session, setCookie } = await createSession(body.lang === "sv" ? "sv" : "en");
        return Response.json(await describe(session), { headers: { "set-cookie": setCookie } });
      },
    },
  },
});
