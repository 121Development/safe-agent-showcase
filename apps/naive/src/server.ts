import handler from "@tanstack/react-start/server-entry";
import { deleteExpiredSessions } from "@showcase/pipeline";

export default {
  fetch: (request) => handler.fetch(request),
  // Daily: delete sessions older than 30 days, with everything that hangs off them.
  scheduled: async (_controller, env) => {
    const deleted = await deleteExpiredSessions(env.DB, Date.now());
    console.log(JSON.stringify({ event: "retention", deleted }));
  },
} satisfies ExportedHandler<Env>;
