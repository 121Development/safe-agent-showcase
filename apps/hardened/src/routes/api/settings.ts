import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { parseConfig } from "@showcase/pipeline";
import { err, sameOrigin } from "../../server/guards";
import { requireSession } from "../../server/session";

export const Route = createFileRoute("/api/settings")({
  server: {
    handlers: {
      // Settings are validated against a fixed list; always-on controls have no setting.
      POST: async ({ request }) => {
        if (!sameOrigin(request)) return err(403, "bad_origin");
        const s = await requireSession(request);
        if (!s) return err(401, "no_session");
        const config = parseConfig(await request.json().catch(() => null));
        if (!config) return err(400, "bad_settings");
        await env.DB.prepare("UPDATE sessions SET config = ? WHERE id = ?").bind(JSON.stringify(config), s.id).run();
        return Response.json({ config });
      },
    },
  },
});
