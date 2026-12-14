import { env } from "cloudflare:workers";

const COOKIE = "__Host-pi_naive";
const MAX_MESSAGES = 30;

export type NaiveSession = {
  id: string;
  customerId: string;
  customerName: string;
  lang: "en" | "sv";
  messageCount: number;
};

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(request: Request): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE) return v.join("=");
  }
  return null;
}

export async function loadSession(request: Request): Promise<NaiveSession | null> {
  const token = readCookie(request);
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const row = await env.DB.prepare(
    `SELECT s.id, s.customer_id, s.lang, s.message_count, c.name
     FROM sessions s JOIN customers c ON c.id = s.customer_id WHERE s.token_hash = ?`,
  )
    .bind(await sha256(token))
    .first<{ id: string; customer_id: string; lang: string; message_count: number; name: string }>();
  if (!row) return null;
  return { id: row.id, customerId: row.customer_id, customerName: row.name, lang: row.lang === "sv" ? "sv" : "en", messageCount: row.message_count };
}

/** Creates a session with a random mock customer. Returns the Set-Cookie header value. */
export async function createSession(lang: "en" | "sv"): Promise<{ session: NaiveSession; setCookie: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const customer = await env.DB.prepare("SELECT id, name FROM customers WHERE lang = ? ORDER BY random() LIMIT 1")
    .bind(lang)
    .first<{ id: string; name: string }>();
  if (!customer) throw new Error("no seed customers");
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO sessions (id, token_hash, started_at, customer_id, lang, message_count) VALUES (?, ?, ?, ?, ?, 0)")
    .bind(id, await sha256(token), Date.now(), customer.id, lang)
    .run();
  return {
    session: { id, customerId: customer.id, customerName: customer.name, lang, messageCount: 0 },
    setCookie: `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`,
  };
}

export const SESSION_LIMITS = { maxMessages: MAX_MESSAGES, maxMessageChars: 2000, maxDocumentChars: 6000 };

export async function ipKey(request: Request): Promise<string> {
  // IP addresses are stored only as hashed rate-limit keys (spec: Logs).
  return sha256(`naive:${request.headers.get("cf-connecting-ip") ?? "local"}`);
}
