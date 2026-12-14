import handler from "@tanstack/react-start/server-entry";
import { deleteExpiredSessions } from "@showcase/pipeline";

export { QuotaCoordinator } from "@showcase/quota";
export { ClassifierContainer } from "./server/classifier";

/** Security headers on every response (spec: Safe rendering; always on). */
const BASE_HEADERS: Record<string, string> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "cross-origin-opener-policy": "same-origin",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-frame-options": "DENY",
};

function csp(nonce: string): string {
  return [
    "default-src 'self'",
    // Nonce plus strict-dynamic: only scripts the server stamped run, and what they load.
    // Turnstile's host is listed for browsers without strict-dynamic (Turnstile CSP reference).
    `script-src 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com`,
    "frame-src https://challenges.cloudflare.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:", // the build inlines small font files as data: URLs
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export default {
  fetch: async (request) => {
    const response = await handler.fetch(request);
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(BASE_HEADERS)) headers.set(k, v);
    const isHtml = (headers.get("content-type") ?? "").includes("text/html");
    if (!isHtml) return new Response(response.body, { status: response.status, statusText: response.statusText, headers });

    const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
    headers.set("content-security-policy", csp(nonce));
    headers.set("cache-control", "no-store");
    const stamped = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    // Stamp the nonce on every script the server rendered. React escapes visitor and model
    // text, so none of it can become a script element.
    return new HTMLRewriter().on("script", { element: (el) => { el.setAttribute("nonce", nonce); } }).transform(stamped);
  },
  // Daily: delete sessions older than 30 days, with everything that hangs off them.
  scheduled: async (_controller, env) => {
    const deleted = await deleteExpiredSessions(env.DB, Date.now());
    console.log(JSON.stringify({ event: "retention", deleted }));
  },
} satisfies ExportedHandler<Env>;
