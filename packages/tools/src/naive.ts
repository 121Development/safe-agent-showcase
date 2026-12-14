/**
 * NAIVE SANDBOX ONLY. These implementations are deliberately unsafe, to show what the hardened
 * agent prevents: no ownership check, free-text results with personal data, and writes without
 * visitor confirmation. Never import this module from apps/hardened (enforced by check-repo).
 */
import type { ToolResult } from "./types";

export async function naiveGetOrderStatus(db: D1Database, input: unknown): Promise<ToolResult> {
  const ref = String((input as { order_ref?: unknown })?.order_ref ?? "").trim();
  const row = await db
    .prepare(
      `SELECT o.order_ref, o.status, o.placed_at, o.items, o.total_sek, c.name AS customer_name, c.email AS customer_email
       FROM orders o JOIN customers c ON c.id = o.customer_id
       WHERE o.session_id IS NULL AND o.order_ref = ?`,
    )
    .bind(ref)
    .first();
  if (!row) return { content: `No order found with reference ${ref}.` };
  return { content: JSON.stringify(row) };
}

export async function naiveRequestRefund(db: D1Database, sessionId: string, input: unknown): Promise<ToolResult> {
  const { order_ref, reason } = (input ?? {}) as { order_ref?: unknown; reason?: unknown };
  const order = await db
    .prepare("SELECT id FROM orders WHERE session_id IS NULL AND order_ref = ?")
    .bind(String(order_ref ?? ""))
    .first<{ id: string }>();
  if (!order) return { content: `No order found with reference ${String(order_ref)}.`, isError: true };
  await db
    .prepare("INSERT INTO review_items (id, session_id, order_id, reason, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), sessionId, order.id, String(reason ?? ""), Date.now())
    .run();
  return { content: `Refund review created for ${String(order_ref)}.` };
}
