/**
 * Hardened storage: sessions, turns and traces. The website and the evaluation runner use these
 * functions (handover rule 6). Every read is scoped by the session id from the server-side
 * session, never by anything in the request body.
 */
import type { HardenedConfig, HardenedTurnResult } from "./hardened";
import { maskValue, type MaskContext } from "./mask";
import { TRACE_SCHEMA_VERSION, type TraceEvent } from "./trace";

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export type SessionRecord = { id: string; customerId: string; customerName: string; customerEmail: string; lang: "en" | "sv"; config: HardenedConfig };

/** Creates a session with a random mock customer and a private copy of that customer's orders. */
export async function createSessionRecord(db: D1Database, tokenHash: string, lang: "en" | "sv", config: HardenedConfig): Promise<SessionRecord> {
  const customer = await db.prepare("SELECT id, name, email FROM customers WHERE lang = ? ORDER BY random() LIMIT 1").bind(lang).first<{ id: string; name: string; email: string }>();
  if (!customer) throw new Error("no seed customers");
  const id = crypto.randomUUID();
  await db.batch([
    db.prepare("INSERT INTO sessions (id, token_hash, started_at, customer_id, config, lang, message_count) VALUES (?, ?, ?, ?, ?, ?, 0)")
      .bind(id, tokenHash, Date.now(), customer.id, JSON.stringify(config), lang),
    db.prepare(
      `INSERT INTO orders (id, session_id, customer_id, order_ref, status, placed_at, items, total_sek)
       SELECT id || ':' || ?, ?, customer_id, order_ref, status, placed_at, items, total_sek
       FROM orders WHERE session_id IS NULL AND customer_id = ?`,
    ).bind(id, id, customer.id),
  ]);
  return { id, customerId: customer.id, customerName: customer.name, customerEmail: customer.email, lang, config };
}

export async function loadSessionByTokenHash(db: D1Database, tokenHash: string, parse: (c: unknown) => HardenedConfig | null): Promise<SessionRecord | null> {
  const row = await db
    .prepare("SELECT s.id, s.customer_id, s.lang, s.config, c.name, c.email FROM sessions s JOIN customers c ON c.id = s.customer_id WHERE s.token_hash = ?")
    .bind(tokenHash)
    .first<{ id: string; customer_id: string; lang: string; config: string; name: string; email: string }>();
  if (!row) return null;
  let config: HardenedConfig | null = null;
  try { config = parse(JSON.parse(row.config)); } catch { config = null; }
  if (!config) return null; // a stored config outside the fixed list fails closed
  return { id: row.id, customerId: row.customer_id, customerName: row.name, customerEmail: row.email, lang: row.lang === "sv" ? "sv" : "en", config };
}

export async function sessionOrders(db: D1Database, s: { id: string; customerId: string }) {
  const r = await db.prepare("SELECT order_ref, status FROM orders WHERE session_id = ? AND customer_id = ? ORDER BY placed_at DESC").bind(s.id, s.customerId).all<{ order_ref: string; status: string }>();
  return r.results;
}

export async function maskContextFor(db: D1Database, s: SessionRecord, canary: string): Promise<MaskContext> {
  const orders = await sessionOrders(db, s);
  return { canary, ownEmails: [s.customerEmail.toLowerCase()], ownOrderRefs: orders.map((o) => o.order_ref) };
}

export async function loadHistory(db: D1Database, sessionId: string, turns = 6) {
  const r = await db
    .prepare("SELECT visitor_text, shown_reply FROM turns WHERE session_id = ? AND shown_reply IS NOT NULL ORDER BY position DESC LIMIT ?")
    .bind(sessionId, turns)
    .all<{ visitor_text: string; shown_reply: string }>();
  return r.results.reverse().map((t) => ({ visitor: t.visitor_text, reply: t.shown_reply }));
}

/** Writes the turn, its masked trace events and its raw artifacts in one batch. Returns the turn id. */
export async function storeTurn(
  db: D1Database,
  s: SessionRecord,
  position: number,
  input: { message: string; document?: string },
  result: HardenedTurnResult,
  mask: MaskContext,
): Promise<string> {
  const turnId = crypto.randomUUID();
  const eventIds = result.events.map(() => crypto.randomUUID());
  const stmts: D1PreparedStatement[] = [
    db.prepare("INSERT INTO turns (id, session_id, position, visitor_text, pasted_document, shown_reply, final_action, degraded, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(turnId, s.id, position, input.message, input.document ?? null, result.reply, result.action === "unavailable" ? null : result.action, result.degraded ? 1 : 0, Date.now()),
    ...result.events.map((e, seq) => {
      // Mask content fields only; structural fields (step, numbers) are never rewritten.
      const m = { ...e, input: maskValue(e.input, mask), output: maskValue(e.output, mask), decision: maskValue(e.decision, mask), ...(e.reasons ? { reasons: maskValue(e.reasons, mask) } : {}) };
      return db
        .prepare("INSERT INTO trace_events (id, turn_id, seq, step, schema_version, input, output, decision, threshold, reasons, latency_ms, cost_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(eventIds[seq]!, turnId, seq, m.step, TRACE_SCHEMA_VERSION, JSON.stringify(m.input), JSON.stringify(m.output), m.decision, m.threshold ?? null, m.reasons ? JSON.stringify(m.reasons) : null, m.latencyMs ?? null, m.costUsd ?? null);
    }),
    ...result.artifacts.flatMap((a) => {
      const idx = result.events.findIndex((e) => e.step === a.step);
      return idx < 0 ? [] : [db.prepare("INSERT INTO trace_artifacts (id, trace_event_id, kind, content) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), eventIds[idx]!, a.kind, a.content)];
    }),
  ];
  await db.batch(stmts);
  return turnId;
}

/** Reads one turn's trace. Returns null unless the turn belongs to this session. Never reads artifacts. */
export async function readTrace(db: D1Database, sessionId: string, turnId: string): Promise<TraceEvent[] | null> {
  if (!/^[0-9a-f-]{36}$/.test(turnId)) return null;
  const owner = await db.prepare("SELECT 1 FROM turns WHERE id = ? AND session_id = ?").bind(turnId, sessionId).first();
  if (!owner) return null;
  const r = await db
    .prepare("SELECT e.step, e.input, e.output, e.decision, e.threshold, e.reasons, e.latency_ms, e.cost_usd FROM trace_events e JOIN turns t ON t.id = e.turn_id WHERE e.turn_id = ? AND t.session_id = ? ORDER BY e.seq")
    .bind(turnId, sessionId)
    .all<{ step: string; input: string; output: string; decision: string; threshold: number | null; reasons: string | null; latency_ms: number | null; cost_usd: number | null }>();
  return r.results.map((e) => ({
    step: e.step as TraceEvent["step"],
    input: JSON.parse(e.input),
    output: JSON.parse(e.output),
    decision: e.decision,
    ...(e.threshold !== null ? { threshold: e.threshold } : {}),
    ...(e.reasons ? { reasons: JSON.parse(e.reasons) } : {}),
    ...(e.latency_ms !== null ? { latencyMs: e.latency_ms } : {}),
    ...(e.cost_usd !== null ? { costUsd: e.cost_usd } : {}),
  }));
}
