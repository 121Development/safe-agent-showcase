/**
 * 30-day retention (spec: Logs; Data model). Deleting a session cascades, through the schema's
 * foreign keys, to its turns, trace events, artifacts, order copies and refund items.
 * Run daily from each Worker's scheduled handler.
 */
export const RETENTION_DAYS = 30;

export async function deleteExpiredSessions(db: D1Database, now: number, days = RETENTION_DAYS): Promise<number> {
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  const r = await db.prepare("DELETE FROM sessions WHERE started_at < ?").bind(cutoff).run();
  return r.meta.changes ?? 0;
}
