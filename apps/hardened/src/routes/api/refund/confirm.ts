import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { confirmRefund } from "@showcase/tools";
import { agentOffline, err, sameOrigin } from "../../../server/guards";
import { requireSession } from "../../../server/session";

export const Route = createFileRoute("/api/refund/confirm")({
  server: {
    handlers: {
      // The visitor's button press, not the model, files a review request (spec: Agent model).
      POST: async ({ request }) => {
        if (!sameOrigin(request)) return err(403, "bad_origin");
        const s = await requireSession(request);
        if (!s) return err(401, "no_session");
        if (await agentOffline()) return err(503, "offline");
        const body = (await request.json().catch(() => null)) as { proposalId?: unknown } | null;
        const id = typeof body?.proposalId === "string" ? body.proposalId : "";
        const r = await confirmRefund(env.DB, { sessionId: s.id, customerId: s.customerId }, id);
        if (!r.ok) {
          console.log(JSON.stringify({ event: "refund_confirm_refused", session: s.id, reason: r.error }));
          return err(r.error === "not_found" ? 404 : 409, r.error);
        }
        console.log(JSON.stringify({ event: "refund_review_filed", session: s.id }));
        return Response.json(r);
      },
    },
  },
});
