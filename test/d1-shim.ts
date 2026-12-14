// Test-only D1Database stand-in on node:sqlite, with the real migrations applied.
// Covers the subset of the D1 API the app uses: prepare/bind/first/all/run and batch.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import customers from "../data/seed/customers.json" with { type: "json" };
import orders from "../data/seed/orders.json" with { type: "json" };

class Stmt {
  constructor(private db: DatabaseSync, private sql: string, private params: unknown[] = []) {}
  bind(...params: unknown[]) { return new Stmt(this.db, this.sql, params); }
  private p() { return this.params.map((v) => (v === undefined ? null : v)) as never[]; }
  async first<T>() { return (this.db.prepare(this.sql).get(...this.p()) ?? null) as T | null; }
  async all<T>() { return { results: this.db.prepare(this.sql).all(...this.p()) as T[], success: true, meta: {} }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.p()); return { success: true, meta: { changes: Number(r.changes) } }; }
  runSync() { this.db.prepare(this.sql).run(...this.p()); }
}

export function createTestD1(which: "hardened" | "naive" = "hardened") {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  const dir = join(import.meta.dirname, "../migrations", which);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) db.exec(readFileSync(join(dir, f), "utf8"));
  const insC = db.prepare("INSERT INTO customers (id, name, email, lang) VALUES (?, ?, ?, ?)");
  for (const c of customers) insC.run(c.id, c.name, c.email, c.lang);
  const insO = db.prepare("INSERT INTO orders (id, session_id, customer_id, order_ref, status, placed_at, items, total_sek) VALUES (?, NULL, ?, ?, ?, ?, ?, ?)");
  for (const o of orders) insO.run(o.id, o.customer_id, o.order_ref, o.status, o.placed_at, JSON.stringify(o.items), o.total_sek);
  const d1 = {
    prepare: (sql: string) => new Stmt(db, sql),
    batch: async (stmts: Stmt[]) => {
      db.exec("BEGIN");
      try { for (const s of stmts) s.runSync(); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; }
      return stmts.map(() => ({ success: true }));
    },
  };
  return { d1: d1 as unknown as D1Database, raw: db };
}

/** Creates a session with its own copy of one customer's orders, as the hardened app does. */
export function createTestSession(raw: DatabaseSync, sessionId: string, customerId: string) {
  raw.prepare("INSERT INTO sessions (id, token_hash, started_at, customer_id, config, lang, message_count) VALUES (?, ?, 0, ?, '{}', 'en', 0)").run(sessionId, `hash-${sessionId}`, customerId);
  raw.prepare(
    `INSERT INTO orders (id, session_id, customer_id, order_ref, status, placed_at, items, total_sek)
     SELECT id || ':' || ?, ?, customer_id, order_ref, status, placed_at, items, total_sek FROM orders WHERE session_id IS NULL AND customer_id = ?`,
  ).run(sessionId, sessionId, customerId);
  return { sessionId, customerId };
}
