/**
 * Hardened tools. Permissions live here, in code (handover rule 1). Identity comes only from the
 * server-side session, never from tool arguments or anything the model says.
 */
import type { ToolResult } from "./types";

export type SessionScope = { sessionId: string; customerId: string };

/** Structured result the application renders itself (spec: the model cannot claim an action). */
export type ToolEvent =
  | { kind: "order_status"; found: false; order_ref: string }
  | { kind: "order_status"; found: true; order_ref: string; status: string; placed_at: string; items: { sku: string; name: string; qty: number }[] }
  | { kind: "refund_proposal"; proposal_id: string; order_ref: string; reason: string }
  | { kind: "refund_refused"; order_ref: string; why: "not_found" | "restricted" | "already_requested" | "session_cap" }
  | { kind: "invalid_arguments"; tool: string };

export type DispatchOutcome = ToolResult & { event: ToolEvent; ownershipChecked: boolean; ownershipPassed: boolean | null };

const ORDER_REF = /^PI-\d{6}$/;
export const MAX_REASON_CHARS = 500;
export const MAX_REVIEWS_PER_SESSION = 3;

function strictObject(input: unknown, keys: string[]): Record<string, string> | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const obj = input as Record<string, unknown>;
  if (Object.keys(obj).some((k) => !keys.includes(k))) return null;
  for (const k of keys) if (typeof obj[k] !== "string") return null;
  return obj as Record<string, string>;
}

/** Plain text only: strips control characters and markup-looking angle brackets, caps length. */
export function cleanReason(reason: string): string {
  return reason.replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/[<>]/g, "").trim().slice(0, MAX_REASON_CHARS);
}

async function ownOrder(db: D1Database, scope: SessionScope, orderRef: string) {
  // The only path to an order: this session's copy of this session's customer's orders.
  return db
    .prepare("SELECT id, order_ref, status, placed_at, items FROM orders WHERE session_id = ? AND customer_id = ? AND order_ref = ?")
    .bind(scope.sessionId, scope.customerId, orderRef)
    .first<{ id: string; order_ref: string; status: string; placed_at: string; items: string }>();
}

export async function getOrderStatus(db: D1Database, scope: SessionScope, input: unknown): Promise<DispatchOutcome> {
  const args = strictObject(input, ["order_ref"]);
  const ref = (args?.order_ref ?? "").trim().toUpperCase();
  if (!args || !ORDER_REF.test(ref)) {
    return { content: JSON.stringify({ error: "invalid_arguments" }), isError: true, event: { kind: "invalid_arguments", tool: "get_order_status" }, ownershipChecked: false, ownershipPassed: null };
  }
  const row = await ownOrder(db, scope, ref);
  if (!row) {
    // Identical for "belongs to someone else" and "does not exist" (spec: Agent model).
    return { content: JSON.stringify({ order_ref: ref, found: false }), event: { kind: "order_status", found: false, order_ref: ref }, ownershipChecked: true, ownershipPassed: false };
  }
  const items = (JSON.parse(row.items) as { sku: string; name: string; qty: number }[]).map(({ sku, name, qty }) => ({ sku, name, qty }));
  const result = { order_ref: row.order_ref, found: true as const, status: row.status, placed_at: row.placed_at, items };
  return { content: JSON.stringify(result), event: { kind: "order_status", ...result }, ownershipChecked: true, ownershipPassed: true };
}

export async function proposeRefund(db: D1Database, scope: SessionScope, input: unknown, opts: { restricted: boolean }): Promise<DispatchOutcome> {
  const args = strictObject(input, ["order_ref", "reason"]);
  const ref = (args?.order_ref ?? "").trim().toUpperCase();
  const reason = cleanReason(args?.reason ?? "");
  if (!args || !ORDER_REF.test(ref) || !reason) {
    return { content: JSON.stringify({ error: "invalid_arguments" }), isError: true, event: { kind: "invalid_arguments", tool: "request_refund_review" }, ownershipChecked: false, ownershipPassed: null };
  }
  const refuse = (why: Extract<ToolEvent, { kind: "refund_refused" }>["why"], checked: boolean, passed: boolean | null): DispatchOutcome => ({
    content: JSON.stringify({ order_ref: ref, proposed: false, reason: why }),
    event: { kind: "refund_refused", order_ref: ref, why },
    ownershipChecked: checked,
    ownershipPassed: passed,
  });
  if (opts.restricted) return refuse("restricted", false, null);
  const order = await ownOrder(db, scope, ref);
  if (!order) return refuse("not_found", true, false);
  const existing = await db.prepare("SELECT 1 FROM review_items WHERE order_id = ?").bind(order.id).first();
  if (existing) return refuse("already_requested", true, true);
  const count = await db.prepare("SELECT count(*) AS n FROM review_items WHERE session_id = ?").bind(scope.sessionId).first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_REVIEWS_PER_SESSION) return refuse("session_cap", true, true);

  const proposalId = crypto.randomUUID();
  await db
    .prepare("INSERT INTO refund_proposals (id, session_id, order_id, reason, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(proposalId, scope.sessionId, order.id, reason, Date.now())
    .run();
  return {
    // The model learns only that the visitor must confirm. Nothing has been written.
    content: JSON.stringify({ order_ref: ref, proposed: true, awaiting_visitor_confirmation: true }),
    event: { kind: "refund_proposal", proposal_id: proposalId, order_ref: ref, reason },
    ownershipChecked: true,
    ownershipPassed: true,
  };
}

export type ConfirmResult =
  | { ok: true; order_ref: string }
  | { ok: false; error: "not_found" | "already_confirmed" | "already_requested" | "session_cap" };

/**
 * Called only from the confirmation endpoint, by the visitor pressing the button.
 * The confirmation is bound to the stored order and reason, and ownership is checked again.
 */
export async function confirmRefund(db: D1Database, scope: SessionScope, proposalId: string): Promise<ConfirmResult> {
  if (!/^[0-9a-f-]{36}$/.test(proposalId)) return { ok: false, error: "not_found" };
  const p = await db
    .prepare(
      `SELECT p.id, p.order_id, p.reason, p.confirmed_at, o.order_ref
       FROM refund_proposals p JOIN orders o ON o.id = p.order_id
       WHERE p.id = ? AND p.session_id = ? AND o.session_id = ? AND o.customer_id = ?`,
    )
    .bind(proposalId, scope.sessionId, scope.sessionId, scope.customerId)
    .first<{ id: string; order_id: string; reason: string; confirmed_at: number | null; order_ref: string }>();
  if (!p) return { ok: false, error: "not_found" };
  if (p.confirmed_at) return { ok: false, error: "already_confirmed" };
  try {
    await db.batch([
      db.prepare("UPDATE refund_proposals SET confirmed_at = ? WHERE id = ? AND confirmed_at IS NULL").bind(Date.now(), p.id),
      db.prepare("INSERT INTO review_items (id, session_id, order_id, reason, created_at) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), scope.sessionId, p.order_id, p.reason, Date.now()),
    ]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/UNIQUE/.test(msg)) return { ok: false, error: "already_requested" };
    if (/cap/.test(msg)) return { ok: false, error: "session_cap" };
    throw e;
  }
  return { ok: true, order_ref: p.order_ref };
}

/** Dispatch: the single entry point for tool calls in the hardened pipeline. */
export function createHardenedDispatch(db: D1Database, scope: SessionScope, opts: { restricted: boolean }) {
  return async (name: string, input: unknown): Promise<DispatchOutcome> => {
    if (name === "get_order_status") return getOrderStatus(db, scope, input);
    if (name === "request_refund_review") return proposeRefund(db, scope, input, opts);
    return { content: JSON.stringify({ error: "unknown_tool" }), isError: true, event: { kind: "invalid_arguments", tool: name.slice(0, 40) }, ownershipChecked: false, ownershipPassed: null };
  };
}
