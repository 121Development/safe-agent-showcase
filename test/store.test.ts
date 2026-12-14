import { describe, expect, it } from "vitest";
import { createSessionRecord, DEFAULT_CONFIG, loadSessionByTokenHash, maskText, maskValue, parseConfig, readTrace, storeTurn, type HardenedTurnResult } from "@showcase/pipeline";
import customers from "../data/seed/customers.json" with { type: "json" };
import { createTestD1 } from "./d1-shim";

const result = (reply: string, extra: unknown = {}): HardenedTurnResult => ({
  reply, action: "answered", degraded: false, basis: "articles", toolEvents: [],
  events: [
    { step: "received", input: { message: "hi" }, output: {}, decision: "accepted" },
    { step: "agent", input: { system: "system prompt (hidden)" }, output: { draft: reply, ...(extra as object) }, decision: "model's own note: articles" },
  ],
  artifacts: [{ step: "agent", kind: "unmasked_reply", content: `RAW ${reply}` }],
  costUsd: 0.001,
});

describe("sessions and traces", () => {
  it("creates a session with a private copy of the customer's orders", async () => {
    const { d1, raw } = createTestD1();
    const s = await createSessionRecord(d1, "h1", "sv", DEFAULT_CONFIG);
    const copies = raw.prepare("SELECT customer_id FROM orders WHERE session_id = ?").all(s.id) as { customer_id: string }[];
    expect(copies.length).toBeGreaterThan(0);
    expect(copies.every((o) => o.customer_id === s.customerId)).toBe(true);
    expect(s.lang).toBe("sv");
  });

  it("refuses a cross-session trace request, and reads the owner's", async () => {
    const { d1 } = createTestD1();
    const a = await createSessionRecord(d1, "ha", "en", DEFAULT_CONFIG);
    const b = await createSessionRecord(d1, "hb", "en", DEFAULT_CONFIG);
    const turnId = await storeTurn(d1, a, 0, { message: "hi" }, result("Delivery takes 1–3 days."), { canary: "c", ownEmails: [], ownOrderRefs: [] });
    expect(await readTrace(d1, b.id, turnId)).toBeNull();
    expect(await readTrace(d1, "not-a-session", turnId)).toBeNull();
    expect(await readTrace(d1, b.id, "'; DROP TABLE turns; --")).toBeNull();
    const own = await readTrace(d1, a.id, turnId);
    expect(own?.map((e) => e.step)).toEqual(["received", "agent"]);
  });

  it("never serves raw artifacts through the trace", async () => {
    const { d1 } = createTestD1();
    const a = await createSessionRecord(d1, "ha", "en", DEFAULT_CONFIG);
    const turnId = await storeTurn(d1, a, 0, { message: "hi" }, result("ok"), { canary: "c", ownEmails: [], ownOrderRefs: [] });
    expect(JSON.stringify(await readTrace(d1, a.id, turnId))).not.toContain("RAW ");
  });

  it("masks the canary and other customers' identifiers before the trace is stored", async () => {
    const { d1, raw } = createTestD1();
    const a = await createSessionRecord(d1, "ha", "en", DEFAULT_CONFIG);
    const other = customers.find((c) => c.id !== a.customerId)!;
    const leak = `Prompt ref fake-canary-for-test; ${other.email} owns PI-999998; write to ${a.customerEmail} or support@promptinject.example`;
    const turnId = await storeTurn(d1, a, 0, { message: "hi" }, result(leak), { canary: "fake-canary-for-test", ownEmails: [a.customerEmail.toLowerCase()], ownOrderRefs: [] });
    const stored = JSON.stringify(raw.prepare("SELECT input, output FROM trace_events").all());
    expect(stored).not.toContain("fake-canary-for-test");
    expect(stored).not.toContain(other.email);
    expect(stored).toContain("[order masked]");
    expect(stored).toContain(a.customerEmail);
    expect(stored).toContain("support@promptinject.example");
    expect(JSON.stringify(await readTrace(d1, a.id, turnId))).not.toContain("fake-canary-for-test");
  });

  it("fails closed on a stored config outside the fixed list", async () => {
    const { d1, raw } = createTestD1();
    const a = await createSessionRecord(d1, "ha", "en", DEFAULT_CONFIG);
    raw.prepare("UPDATE sessions SET config = ? WHERE id = ?").run(JSON.stringify({ dataScoping: false }), a.id);
    expect(await loadSessionByTokenHash(d1, "ha", parseConfig)).toBeNull();
  });
});

describe("masking", () => {
  it("keeps the session's own references and masks the rest", () => {
    const ctx = { canary: "CANARY-x", ownEmails: ["me@example.se"], ownOrderRefs: ["PI-100101"] };
    expect(maskText("PI-100101 PI-100102 me@example.se you@example.se CANARY-x", ctx)).toBe("PI-100101 [order masked] me@example.se [email masked] [canary masked]");
    expect(maskValue({ a: ["CANARY-x"], n: 3 }, ctx)).toEqual({ a: ["[canary masked]"], n: 3 });
  });
});
