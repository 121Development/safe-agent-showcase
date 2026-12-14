import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { readTrace } from "@showcase/pipeline";
import { err } from "../../server/guards";
import { requireSession } from "../../server/session";

export const Route = createFileRoute("/api/trace")({
  server: {
    handlers: {
      // Only the session that produced a trace can read it. Unknown and foreign turns look the same.
      GET: async ({ request }) => {
        const s = await requireSession(request);
        if (!s) return err(401, "no_session");
        const turn = new URL(request.url).searchParams.get("turn") ?? "";
        const trace = await readTrace(env.DB, s.id, turn);
        if (!trace) return err(404, "not_found");
        return Response.json({ trace });
      },
    },
  },
});
