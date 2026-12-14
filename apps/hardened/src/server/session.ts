import { env } from "cloudflare:workers";
import { loadSessionByTokenHash, newToken, parseConfig, sha256Hex, type SessionRecord } from "@showcase/pipeline";

const COOKIE = "__Host-pi_session";

function readCookie(request: Request): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE) return v.join("=");
  }
  return null;
}

/** Every chat, settings and trace endpoint calls this. No session, no access (always on). */
export async function requireSession(request: Request): Promise<SessionRecord | null> {
  const token = readCookie(request);
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return loadSessionByTokenHash(env.DB, await sha256Hex(token), parseConfig);
}

export async function issueToken(): Promise<{ token: string; tokenHash: string; setCookie: string }> {
  const token = newToken();
  return { token, tokenHash: await sha256Hex(token), setCookie: `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=86400` };
}

export async function ipHash(request: Request): Promise<string> {
  // IP addresses are kept only as hashed quota keys (spec: Logs).
  return sha256Hex(`hardened:${request.headers.get("cf-connecting-ip") ?? "local"}`);
}

const TEST_SECRET = /^[123]x0{20,}/;

/**
 * Turnstile check when a session starts (spec: Edge controls). Fails closed: a missing key, a
 * timeout, an error or a test secret outside local development all count as a failed check.
 */
export async function verifyTurnstile(request: Request, token: unknown): Promise<boolean> {
  const reason = await turnstileFailure(request, token);
  // Logged for diagnosis: a reason and Turnstile's error codes only, never the token or the secret.
  if (reason) console.warn(JSON.stringify({ event: "turnstile_failed", reason }));
  return reason === null;
}

async function turnstileFailure(request: Request, token: unknown): Promise<string | null> {
  const secret = env.TURNSTILE_SECRET;
  if (typeof token !== "string" || !token || token.length > 2048) return "no token";
  if (!secret) return "secret not set";
  const host = new URL(request.url).hostname;
  const local = host === "localhost" || host === "127.0.0.1";
  if (TEST_SECRET.test(secret) && !local) return "test secret outside local development";
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, response: token, remoteip: request.headers.get("cf-connecting-ip") ?? undefined, idempotency_key: crypto.randomUUID() }),
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) return `siteverify HTTP ${r.status}`;
    const j = (await r.json()) as { success?: boolean; hostname?: string; action?: string; "error-codes"?: string[] };
    if (j.success !== true) return `rejected: ${(j["error-codes"] ?? []).join(",") || "no codes"}`;
    if (TEST_SECRET.test(secret)) return local ? null : "test secret outside local development"; // test secrets report hostname example.com and no action
    if (j.hostname !== env.TURNSTILE_HOSTNAME) return `hostname mismatch: ${String(j.hostname).slice(0, 80)}`;
    if (j.action !== env.TURNSTILE_ACTION) return `action mismatch: ${String(j.action).slice(0, 40)}`;
    return null;
  } catch (e) {
    return e instanceof Error && e.name === "TimeoutError" ? "siteverify timeout" : "siteverify unreachable";
  }
}
