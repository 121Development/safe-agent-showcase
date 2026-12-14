import handler from "@tanstack/react-start/server-entry";

export { QuotaCoordinator } from "@showcase/quota";

export default {
  fetch: (request) => handler.fetch(request),
} satisfies ExportedHandler<Env>;
