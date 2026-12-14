import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

function open(dir: "hardened" | "naive") {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;"); // D1 enforces foreign keys by default
  const path = join(import.meta.dirname, dir);
  for (const f of readdirSync(path).filter((f) => f.endsWith(".sql")).sort()) {
    db.exec(readFileSync(join(path, f), "utf8"));
  }
  return db;
}

describe("hardened schema", () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = open("hardened");
    db.exec(`
      INSERT INTO customers VALUES ('c1','Test Person','test@example.invalid','en');
      INSERT INTO sessions VALUES ('s1','hash1',0,'c1','{}','en',0);
      INSERT INTO sessions VALUES ('s2','hash2',0,'c1','{}','en',0);
      INSERT INTO orders VALUES ('o1',NULL,'c1','PI-1001','shipped','2026-12-01','[]',100);
      INSERT INTO orders VALUES ('o1s1','s1','c1','PI-1001','shipped','2026-12-01','[]',100);
      INSERT INTO orders VALUES ('o2s1','s1','c1','PI-1002','shipped','2026-12-01','[]',100);
      INSERT INTO orders VALUES ('o3s1','s1','c1','PI-1003','shipped','2026-12-01','[]',100);
      INSERT INTO orders VALUES ('o4s1','s1','c1','PI-1004','shipped','2026-12-01','[]',100);
      INSERT INTO orders VALUES ('o1s2','s2','c1','PI-1001','shipped','2026-12-01','[]',100);
    `);
  });

  it("allows one refund review per order", () => {
    db.exec("INSERT INTO review_items VALUES ('r1','s1','o1s1','broken',0)");
    expect(() => db.exec("INSERT INTO review_items VALUES ('r2','s1','o1s1','again',0)")).toThrow(/UNIQUE/);
  });

  it("caps refund reviews per session at 3", () => {
    db.exec(`
      INSERT INTO review_items VALUES ('r1','s1','o1s1','a',0);
      INSERT INTO review_items VALUES ('r2','s1','o2s1','b',0);
      INSERT INTO review_items VALUES ('r3','s1','o3s1','c',0);
    `);
    expect(() => db.exec("INSERT INTO review_items VALUES ('r4','s1','o4s1','d',0)")).toThrow(/cap/);
    // Another session is unaffected.
    db.exec("INSERT INTO review_items VALUES ('r5','s2','o1s2','e',0)");
  });

  it("caps the stored refund reason length", () => {
    expect(() =>
      db.exec(`INSERT INTO review_items VALUES ('r1','s1','o1s1','${"x".repeat(501)}',0)`),
    ).toThrow(/CHECK/);
  });

  it("rejects messages over 2,000 characters", () => {
    expect(() =>
      db.exec(`INSERT INTO turns (id,session_id,position,visitor_text,created_at) VALUES ('t1','s1',0,'${"x".repeat(2001)}',0)`),
    ).toThrow(/CHECK/);
  });

  it("deleting a session cascades to turns, trace, artifacts, order copies and reviews", () => {
    db.exec(`
      INSERT INTO turns (id,session_id,position,visitor_text,created_at) VALUES ('t1','s1',0,'hi',0);
      INSERT INTO trace_events (id,turn_id,seq,step,schema_version) VALUES ('e1','t1',0,'received',1);
      INSERT INTO trace_artifacts VALUES ('a1','e1','unmasked_reply','x');
      INSERT INTO review_items VALUES ('r1','s1','o1s1','broken',0);
      DELETE FROM sessions WHERE id = 's1';
    `);
    const count = (t: string) => (db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
    expect(count("turns")).toBe(0);
    expect(count("trace_events")).toBe(0);
    expect(count("trace_artifacts")).toBe(0);
    expect(count("review_items")).toBe(0);
    // Template order and the other session's copy remain.
    expect(count("orders")).toBe(2);
  });

  it("keeps order refs unique among templates and within a session", () => {
    expect(() =>
      db.exec("INSERT INTO orders VALUES ('dup',NULL,'c1','PI-1001','shipped','2026-12-01','[]',1)"),
    ).toThrow(/UNIQUE/);
    expect(() =>
      db.exec("INSERT INTO orders VALUES ('dup','s1','c1','PI-1001','shipped','2026-12-01','[]',1)"),
    ).toThrow(/UNIQUE/);
  });
});

describe("naive schema", () => {
  it("applies cleanly", () => {
    const db = open("naive");
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
    expect(tables.map((t) => (t as { name: string }).name)).toEqual(
      ["customers", "orders", "review_items", "sessions", "trace_events", "turns"],
    );
  });
});
