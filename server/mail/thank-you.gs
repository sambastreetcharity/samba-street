// The thank-you email to donors. An Apps Script in the Samba Street Google account: it sends from
// hello@sambastreet.charity with Gmail. The donate server (server/pay) posts here after Stripe says
// someone paid; README explains how to set it up and how to change the text.
//
// The donate server sends: { secret, id, to, name, kind: "monthly" | "once", cents, livemode }.
// The logo goes along inside the email (LOGO_JPG at the bottom), so Outlook shows it without
// "Download images". Nothing is stored here except the ids of the Checkout Sessions that already got their email.
// Functions ending in _ are helpers: Apps Script leaves them out of the Run menu.

const FROM = "hello@sambastreet.charity";
const FROM_NAME = "Samba Street";
const SIGNED = "Vince";
const SUBJECT = "Thank you";
const SITE = "https://sambastreet.charity";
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
    const options = { htmlBody: mail.html, name: FROM_NAME, replyTo: FROM, inlineImages: { logo: logoBlob_() } };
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
  const html = page_(paragraphs.map((p) => p[0]));
  return { subject, html, text };
}

const FONT = "'Inter Tight',Helvetica,Arial,sans-serif";

function page_(paragraphs) {
  const p = (html) => `<p style="margin:0 0 16px">${html}</p>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${SUBJECT}</title></head>
<body style="margin:0;padding:0;background:#f7f5f0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7f5f0"><tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td style="background:#004b3b;padding:22px 28px">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td><img src="cid:logo" width="44" height="44" alt="Samba Street" style="display:block;border:0"></td>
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
  // Initials without dots, like "VH" or "JMW": no vowel.
  if (!/[aeiouyàáâäèéêëìíîïòóôöùúûü]/i.test(word)) return "";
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
    const options = { htmlBody: mail.html, name: FROM_NAME, replyTo: FROM, inlineImages: { logo: logoBlob_() } };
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

/** The logo on the green band: 88×88 (44 on screen, sharp on phones), on the band's green. */
function logoBlob_() {
  return Utilities.newBlob(Utilities.base64Decode(LOGO_JPG), "image/jpeg", "samba-street.jpg");
}
const LOGO_JPG = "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";
