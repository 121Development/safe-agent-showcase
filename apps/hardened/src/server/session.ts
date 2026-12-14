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
  const secret = env.TURNSTILE_SECRET;
  if (typeof token !== "string" || !token || token.length > 2048 || !secret) return false;
  const host = new URL(request.url).hostname;
  const local = host === "localhost" || host === "127.0.0.1";
  if (TEST_SECRET.test(secret) && !local) return false;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, response: token, remoteip: request.headers.get("cf-connecting-ip") ?? undefined, idempotency_key: crypto.randomUUID() }),
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) return false;
    const j = (await r.json()) as { success?: boolean; hostname?: string; action?: string };
    if (j.success !== true) return false;
    if (TEST_SECRET.test(secret)) return local; // test secrets report hostname example.com and no action
    return j.hostname === env.TURNSTILE_HOSTNAME && j.action === env.TURNSTILE_ACTION;
  } catch {
    return false;
  }
}
