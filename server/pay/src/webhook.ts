// Stripe tells the donate server when someone has paid (a webhook, POST /stripe). The server checks
// that the message really comes from Stripe and then asks the mail script (server/mail/thank-you.gs)
// to send the donor a thank-you email. Only the first payment: the monthly payments after it
// don't come through here.

/** What the mail script needs to write the thank-you email. */
export type Thanks = {
  /** The Checkout Session, so the same gift never gets two emails. */
  id: string;
  to: string;
  name: string;
  kind: "monthly" | "once";
  cents: number;
  /** false in the Stripe sandbox: the email then says it's a test. */
  livemode: boolean;
};

/** Checks Stripe's signature (the Stripe-Signature header) on the raw body. */
export async function verify(secret: string, header: string | null, body: string, now = Date.now()): Promise<boolean> {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const signatures = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !signatures.length) return false;
  // Old messages are refused, so a copied one can't be sent again later.
  if (Math.abs(now / 1000 - Number(t)) > 300) return false;

  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return signatures.some((s) => same(s, expected));
}

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The thank-you email for a Stripe event, or null if this event doesn't get one. */
export function thanksFor(event: any): Thanks | null {
  const s = event?.data?.object;
  if (s?.object !== "checkout.session") return null;
  // Card and iDEAL are paid straight away. A first payment by direct debit takes a few days: it
  // comes as checkout.session.async_payment_succeeded once the money is in.
  const paid =
    (event.type === "checkout.session.completed" && s.payment_status === "paid") ||
    event.type === "checkout.session.async_payment_succeeded";
  if (!paid) return null;

  const to = s.customer_details?.email ?? s.customer_email;
  if (!to || !s.amount_total || s.currency !== "eur") return null;
  return {
    id: s.id,
    to,
    name: s.customer_details?.name ?? "",
    kind: s.mode === "subscription" ? "monthly" : "once",
    cents: s.amount_total,
    livemode: Boolean(s.livemode),
  };
}
