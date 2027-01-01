import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { thanksFor, verify } from "./webhook.ts";

const secret = "whsec_test";
const sign = (body: string, t: number, key = secret) => `t=${t},v1=${createHmac("sha256", key).update(`${t}.${body}`).digest("hex")}`;
const now = 1_800_000_000_000;
const t = now / 1000;

test("a message signed by Stripe is accepted", async () => {
  assert.equal(await verify(secret, sign("{}", t), "{}", now), true);
});

test("wrong key, changed body, old message or no header are refused", async () => {
  assert.equal(await verify(secret, sign("{}", t, "whsec_other"), "{}", now), false);
  assert.equal(await verify(secret, sign("{}", t), '{"a":1}', now), false);
  assert.equal(await verify(secret, sign("{}", t - 600), "{}", now), false);
  assert.equal(await verify(secret, null, "{}", now), false);
  assert.equal(await verify(secret, "nonsense", "{}", now), false);
});

const session = (o: Record<string, unknown>) => ({
  object: "checkout.session", id: "cs_live_1", mode: "subscription", payment_status: "paid",
  amount_total: 1000, currency: "eur", livemode: true,
  customer_details: { email: "anna@example.com", name: "Anna de Vries" }, ...o,
});
const event = (type: string, o: Record<string, unknown> = {}) => ({ type, data: { object: session(o) } });

test("a paid monthly gift gets a thank-you email", () => {
  assert.deepEqual(thanksFor(event("checkout.session.completed")), {
    id: "cs_live_1", to: "anna@example.com", name: "Anna de Vries", kind: "monthly", cents: 1000, livemode: true,
  });
});

test("a one-off gift is 'once'", () => {
  assert.equal(thanksFor(event("checkout.session.completed", { mode: "payment", amount_total: 2500 }))?.kind, "once");
});

test("direct debit: not at completed, but when the money is in", () => {
  assert.equal(thanksFor(event("checkout.session.completed", { payment_status: "unpaid" })), null);
  assert.equal(thanksFor(event("checkout.session.async_payment_succeeded", { payment_status: "paid" }))?.kind, "monthly");
});

test("other events, no email or another currency: nothing", () => {
  assert.equal(thanksFor(event("checkout.session.expired")), null);
  assert.equal(thanksFor(event("checkout.session.async_payment_failed")), null);
  assert.equal(thanksFor({ type: "invoice.paid", data: { object: { object: "invoice" } } }), null);
  assert.equal(thanksFor(event("checkout.session.completed", { customer_details: {} })), null);
  assert.equal(thanksFor(event("checkout.session.completed", { currency: "usd" })), null);
});
