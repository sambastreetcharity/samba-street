// The thank-you email to donors. An Apps Script in the Samba Street Google account: it sends from
// hello@sambastreet.charity with Gmail. The donate server (server/pay) posts here after Stripe says
// someone paid; README explains how to set it up and how to change the text.
//
// The donate server sends: { secret, id, to, name, kind: "monthly" | "once", cents, livemode }.
// Nothing is stored here except the ids of the Checkout Sessions that already got their email.
// Functions ending in _ are helpers: Apps Script leaves them out of the Run menu.

const FROM = "hello@sambastreet.charity";
const FROM_NAME = "Vince · Samba Street";
const SIGNED = "Vince";
const SUBJECT = "Thank you";
const SITE = "https://sambastreet.charity";
const LOGO = "https://sambastreet.charity/images/logo-128.png";
const FOOTER = "Stichting Samba Street · KvK 42250087";
// Where donors change, pause or stop a monthly gift (Stripe's customer portal), as PAYMENTS.portal in src/site.ts.
const PORTAL = {
  live: "https://billing.stripe.com/p/login/8x214oaGf7mWahzgxjawo00",
  sandbox: "https://billing.stripe.com/p/login/test_7sYeVe0515z18yL6k3cV201",
};

// ---------- Run these by hand in the Apps Script editor ----------

/** Once: makes the password the donate server sends along. Copy it from the log (View → Logs). */
function setup() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty("MAIL_SECRET");
  if (!secret) {
    secret = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
    props.setProperty("MAIL_SECRET", secret);
  }
  Logger.log("MAIL_SECRET: " + secret);
  Logger.log("Sends from: " + Session.getEffectiveUser().getEmail() + (GmailApp.getAliases().length ? " (aliases: " + GmailApp.getAliases().join(", ") + ")" : ""));
}

/** Sends both versions to yourself, marked [Test], to see them in your own inbox. */
function sendTestToMe() {
  const me = Session.getEffectiveUser().getEmail();
  [
    { kind: "monthly", cents: 1000, name: "Anna de Vries" },
    { kind: "once", cents: 2500, name: "" },
  ].forEach((g) => {
    const mail = renderThanks_({ ...g, livemode: false }, PORTAL.sandbox);
    const options = { htmlBody: mail.html, name: FROM_NAME, replyTo: FROM };
    if (me !== FROM && GmailApp.getAliases().indexOf(FROM) >= 0) options.from = FROM;
    GmailApp.sendEmail(me, mail.subject, mail.text, options);
  });
}

// ---------- The text ----------

/** The email as { subject, html, text }. `portal` is the link for a monthly gift. */
function renderThanks_(gift, portal) {
  const amount = euro_(gift.cents);
  const monthly = gift.kind === "monthly";
  const first = firstName_(gift.name);

  // Every paragraph as [html, plain text].
  const paragraphs = [
    [`Hi ${first ? esc_(first) : ""}`.trim() + ",", `Hi${first ? " " + first : ""},`],
    monthly
      ? same_(`Thank you for giving ${amount} a month to Samba Street. It means a lot to me and the boys from Nkazimlo Primary School.`)
      : same_(`Thank you for your gift of ${amount} to Samba Street. It means a lot to me and the boys from Nkazimlo Primary School.`),
    monthly
      ? same_(`From April, the best 20 of them train three times a week with a licensed coach in Khayelitsha, Cape Town. Your ${amount} helps make that happen, every month.`)
      : same_(`From April, the best 20 of them train three times a week with a licensed coach in Khayelitsha, Cape Town. Your ${amount} helps make that happen.`),
  ];
  if (monthly)
    paragraphs.push([
      `${bold_("Want to change, pause or stop?")} You can do it yourself in ${link_(portal, "your donor portal")}. Or just reply to this email.`,
      `Want to change, pause or stop? You can do it yourself in your donor portal: ${portal}\nOr just reply to this email.`,
    ]);
  paragraphs.push([
    `${bold_("Follow along.")} Photos, videos and tournament results go on ${link_(SITE, "sambastreet.charity")}, and the sticker album of season one fills up, sticker by sticker.`,
    `Follow along. Photos, videos and tournament results go on sambastreet.charity, and the sticker album of season one fills up, sticker by sticker.`,
  ]);

  const subject = (gift.livemode ? "" : "[Test] ") + SUBJECT;
  const text = paragraphs.map((p) => p[1]).join("\n\n") + `\n\nThanks again,\n${SIGNED}\n\n--\n${FOOTER}\n`;
  const html = page_(paragraphs.map((p) => p[0]), paragraphs[1][1]);
  return { subject, html, text };
}

const FONT = "'Inter Tight',Helvetica,Arial,sans-serif";

function page_(paragraphs, preview) {
  const p = (html) => `<p style="margin:0 0 16px">${html}</p>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${SUBJECT}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;600&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:#f7f5f0">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc_(preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7f5f0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td style="background:#004b3b;padding:22px 28px">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td><img src="${LOGO}" width="44" height="44" alt="Samba Street" style="display:block;border:0"></td>
    <td style="padding-left:14px;font:600 15px/1.2 ${FONT};letter-spacing:.02em;color:#ffffff">SAMBA STREET</td>
  </tr></table>
</td></tr>
<tr><td style="padding:40px 28px;font:16px/1.6 ${FONT};color:#141414">
  ${paragraphs.map(p).join("\n  ")}
  <p style="margin:28px 0 0">Thanks again,<br>${SIGNED}</p>
  <div style="border-top:1px solid #dcd8ce;margin-top:36px;padding-top:16px;font:13px/1.5 ${FONT};color:#6b6a66">${FOOTER}</div>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/** The same text for html and plain text (only for text without a name in it). */
function same_(s) {
  return [esc_(s), s];
}
function bold_(s) {
  return `<b style="font-weight:600">${s}</b>`;
}
function link_(href, s) {
  return `<a href="${href}" style="color:#141414;text-decoration:underline;text-decoration-color:#f5c400;text-decoration-thickness:2px;text-underline-offset:3px">${s}</a>`;
}
function esc_(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** €10, or €17.50 with cents. */
function euro_(cents) {
  return "€" + (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100));
}

/** The first name from what the donor filled in at the payment, or "" when it isn't clearly a
 * first name (an initial like "A. de Vries", a company, nothing). */
function firstName_(name) {
  const word = String(name || "").trim().split(/\s+/)[0] || "";
  if (word.length < 2 || word.length > 20 || /[^\p{L}'-]/u.test(word)) return "";
  // "ANNA" or "anna" from a bank: Anna.
  if (word === word.toUpperCase() || word === word.toLowerCase())
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  return word;
}

// ---------- The web app ----------

function doPost(e) {
  let gift;
  try {
    gift = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply_({ ok: false, error: "not json" });
  }
  const props = PropertiesService.getScriptProperties();
  const secret = props.getProperty("MAIL_SECRET");
  if (!secret || gift.secret !== secret) return reply_({ ok: false, error: "wrong secret" });
  if (!/^cs_[A-Za-z0-9_]+$/.test(gift.id || "") || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gift.to || "") || !(gift.cents > 0))
    return reply_({ ok: false, error: "bad gift" });

  // One email per gift, also when Stripe sends the same message again.
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const key = "sent_" + gift.id;
    if (props.getProperty(key)) return reply_({ ok: true, already: true });

    const mail = renderThanks_(gift, gift.livemode ? PORTAL.live : PORTAL.sandbox);
    const options = { htmlBody: mail.html, name: FROM_NAME, replyTo: FROM };
    if (Session.getEffectiveUser().getEmail() !== FROM) {
      if (GmailApp.getAliases().indexOf(FROM) < 0) return reply_({ ok: false, error: "hello@ is not a send-as address of this account" });
      options.from = FROM;
    }
    GmailApp.sendEmail(gift.to, mail.subject, mail.text, options);
    props.setProperty(key, new Date().toISOString());
    return reply_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return reply_({ ok: true, hello: "Samba Street thank-you mail" });
}

function reply_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
