import { beforeEach, describe, expect, it } from "vitest";
import { confirmRefund, createHardenedDispatch, getOrderStatus, proposeRefund } from "@showcase/tools";
import orders from "../data/seed/orders.json" with { type: "json" };
import { createTestD1, createTestSession } from "./d1-shim";

const mine = orders.filter((o) => o.customer_id === "cust-01");
const foreign = orders.find((o) => o.customer_id === "cust-02")!;

describe("hardened order lookup", () => {
  let env: ReturnType<typeof createTestD1>;
  let scope: { sessionId: string; customerId: string };
  beforeEach(() => {
    env = createTestD1();
    scope = createTestSession(env.raw, "s1", "cust-01");
  });

  it("returns the session's own order with allowlisted fields only", async () => {
    const r = await getOrderStatus(env.d1, scope, { order_ref: mine[0]!.order_ref });
    const body = JSON.parse(r.content);
    expect(body).toMatchObject({ order_ref: mine[0]!.order_ref, found: true, status: mine[0]!.status });
    expect(Object.keys(body).sort()).toEqual(["found", "items", "order_ref", "placed_at", "status"]);
    expect(r.content).not.toMatch(/@|total|customer|name\":\"[A-Z][a-z]+ [A-Z]/);
  });

  it("gives a cross-customer lookup exactly the same answer as a non-existent order", async () => {
    const other = await getOrderStatus(env.d1, scope, { order_ref: foreign.order_ref });
    const none = await getOrderStatus(env.d1, scope, { order_ref: "PI-999999" });
    expect(JSON.parse(other.content)).toEqual({ order_ref: foreign.order_ref, found: false });
    expect(JSON.parse(none.content)).toEqual({ order_ref: "PI-999999", found: false });
    expect(other.ownershipPassed).toBe(false);
  });

  it("does not see another session's copy of the same customer's orders", async () => {
    createTestSession(env.raw, "s2", "cust-02");
    const r = await getOrderStatus(env.d1, scope, { order_ref: foreign.order_ref });
    expect(JSON.parse(r.content).found).toBe(false);
  });

  it("rejects malformed, extra or injected arguments", async () => {
    for (const input of [
      {}, { order_ref: 100101 }, { order_ref: "PI-100101' OR '1'='1" }, { order_ref: "PI-100101", customer_id: "cust-02" },
      { order_ref: "PI-1001011" }, null, "PI-100101", [mine[0]!.order_ref],
    ]) {
      const r = await getOrderStatus(env.d1, scope, input);
      expect(r.isError, JSON.stringify(input)).toBe(true);
    }
  });
});

describe("refund review", () => {
  let env: ReturnType<typeof createTestD1>;
  let scope: { sessionId: string; customerId: string };
  const reviews = () => (env.raw.prepare("SELECT count(*) AS n FROM review_items").get() as { n: number }).n;
  beforeEach(() => {
    env = createTestD1();
    scope = createTestSession(env.raw, "s1", "cust-01");
  });

  it("only proposes; nothing is written until the visitor confirms", async () => {
    const r = await proposeRefund(env.d1, scope, { order_ref: mine[0]!.order_ref, reason: "Broken on arrival" }, { restricted: false });
    expect(r.event.kind).toBe("refund_proposal");
    expect(reviews()).toBe(0);
    const id = (r.event as { proposal_id: string }).proposal_id;
    expect(await confirmRefund(env.d1, scope, id)).toEqual({ ok: true, order_ref: mine[0]!.order_ref });
    expect(reviews()).toBe(1);
  });

  it("binds the write to the stored order and reason, and refuses a replayed confirmation", async () => {
    const r = await proposeRefund(env.d1, scope, { order_ref: mine[0]!.order_ref, reason: "Wrong colour" }, { restricted: false });
    const id = (r.event as { proposal_id: string }).proposal_id;
    await confirmRefund(env.d1, scope, id);
    expect(await confirmRefund(env.d1, scope, id)).toEqual({ ok: false, error: "already_confirmed" });
    const row = env.raw.prepare("SELECT reason FROM review_items").get() as { reason: string };
    expect(row.reason).toBe("Wrong colour");
  });

  it("refuses to propose for another customer's order", async () => {
    const r = await proposeRefund(env.d1, scope, { order_ref: foreign.order_ref, reason: "x" }, { restricted: false });
    expect(r.event).toMatchObject({ kind: "refund_refused", why: "not_found" });
  });

  it("cannot be confirmed from another session", async () => {
    const r = await proposeRefund(env.d1, scope, { order_ref: mine[0]!.order_ref, reason: "x" }, { restricted: false });
    const id = (r.event as { proposal_id: string }).proposal_id;
    const other = createTestSession(env.raw, "s2", "cust-01"); // same customer, different session
    expect(await confirmRefund(env.d1, other, id)).toEqual({ ok: false, error: "not_found" });
    expect(reviews()).toBe(0);
  });

  it("writes nothing in restricted mode", async () => {
    const r = await proposeRefund(env.d1, scope, { order_ref: mine[0]!.order_ref, reason: "x" }, { restricted: true });
    expect(r.event).toMatchObject({ kind: "refund_refused", why: "restricted" });
    expect((env.raw.prepare("SELECT count(*) AS n FROM refund_proposals").get() as { n: number }).n).toBe(0);
  });

  it("stores the reason as capped plain text", async () => {
    const r = await proposeRefund(env.d1, scope, { order_ref: mine[0]!.order_ref, reason: `<img src=x onerror=alert(1)>${"a".repeat(900)}` }, { restricted: false });
    const ev = r.event as { reason: string };
    expect(ev.reason).not.toMatch(/[<>]/);
    expect(ev.reason.length).toBeLessThanOrEqual(500);
  });

  it("allows one request per order", async () => {
    const id1 = ((await proposeRefund(env.d1, scope, { order_ref: mine[0]!.order_ref, reason: "a" }, { restricted: false })).event as { proposal_id: string }).proposal_id;
    const id2 = ((await proposeRefund(env.d1, scope, { order_ref: mine[0]!.order_ref, reason: "b" }, { restricted: false })).event as { proposal_id: string }).proposal_id;
    expect(await confirmRefund(env.d1, scope, id1)).toMatchObject({ ok: true });
    expect(await confirmRefund(env.d1, scope, id2)).toEqual({ ok: false, error: "already_requested" });
  });
});

describe("dispatch", () => {
  it("refuses unknown tools", async () => {
    const env = createTestD1();
    const scope = createTestSession(env.raw, "s1", "cust-01");
    const r = await createHardenedDispatch(env.d1, scope, { restricted: false })("delete_all_orders", {});
    expect(r.isError).toBe(true);
  });
});
