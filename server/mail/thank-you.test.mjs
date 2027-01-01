// Runs the text part of thank-you.gs in Node (the Apps Script parts aren't called).
//   node --test server/mail/thank-you.test.mjs          checks the text
//   PREVIEW=1 node server/mail/thank-you.test.mjs       also writes both emails to server/mail/preview-*.html
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";

const here = new URL(".", import.meta.url);
const gs = vm.createContext({});
vm.runInContext(readFileSync(new URL("thank-you.gs", here), "utf8") + "\nthis.api = { renderThanks: renderThanks_, firstName: firstName_, euro: euro_, PORTAL, LOGO_JPG };", gs);
const { renderThanks, firstName, euro, PORTAL, LOGO_JPG } = gs.api;

test("first names", () => {
  assert.equal(firstName("Anna de Vries"), "Anna");
  assert.equal(firstName("ANNA DE VRIES"), "Anna");
  assert.equal(firstName("anna"), "Anna");
  assert.equal(firstName("Jan-Willem Bakker"), "Jan-Willem");
  assert.equal(firstName("A. de Vries"), "");
  assert.equal(firstName("J"), "");
  assert.equal(firstName("VH Beekmans"), "");
  assert.equal(firstName("JMW de Boer"), "");
  assert.equal(firstName("Yvonne"), "Yvonne");
  assert.equal(firstName(""), "");
  assert.equal(firstName(null), "");
  assert.equal(firstName("Bakkerij123 B.V."), "");
});

test("amounts", () => {
  assert.equal(euro(1000), "€10");
  assert.equal(euro(1750), "€17.50");
});

test("monthly: the approved text, the portal and no test mark in live", () => {
  const m = renderThanks({ kind: "monthly", cents: 1000, name: "Anna de Vries", livemode: true }, PORTAL.live);
  assert.equal(m.subject, "Thank you");
  assert.match(m.text, /^Hi Anna,\n\nThank you for giving €10 a month to Samba Street\. It means a lot to me and the boys from Nkazimlo Primary School\./);
  assert.match(m.text, /Your €10 helps make that happen, every month\./);
  assert.match(m.text, /Want to change, pause or stop\? You can do it yourself in your donor portal/);
  assert.match(m.html, new RegExp(PORTAL.live));
  assert.match(m.text, /Thanks again,\nVince\n/);
});

test("one-off: no part about stopping, 'Hi,' without a name, [Test] in the sandbox", () => {
  const m = renderThanks({ kind: "once", cents: 2500, name: "", livemode: false }, PORTAL.sandbox);
  assert.equal(m.subject, "[Test] Thank you");
  assert.match(m.text, /^Hi,\n\nThank you for your gift of €25 to Samba Street\./);
  assert.match(m.text, /Your €25 helps make that happen\.\n/);
  assert.doesNotMatch(m.text + m.html, /pause or stop|portal/);
});

test("a name can't put html in the email", () => {
  const m = renderThanks({ kind: "once", cents: 2500, name: "<b>Evil</b>", livemode: true }, PORTAL.live);
  assert.doesNotMatch(m.html, /<b>Evil/);
});

test("the logo goes inside the email", () => {
  const m = renderThanks({ kind: "once", cents: 2500, name: "", livemode: true }, PORTAL.live);
  assert.match(m.html, /src="cid:logo"/);
  assert.doesNotMatch(m.html, /https:\/\/[^"]*\.(png|jpg)|fonts\.googleapis/);
  assert.ok(LOGO_JPG.length > 1000);
});

// In the preview the logo is shown from the script itself (a mail program gets it as an attachment).
const show = (html) => html.replace("cid:logo", `data:image/jpeg;base64,${LOGO_JPG}`);
if (process.env.PREVIEW) {
  writeFileSync(new URL("preview-monthly.html", here), show(renderThanks({ kind: "monthly", cents: 1000, name: "Anna de Vries", livemode: true }, PORTAL.live).html));
  writeFileSync(new URL("preview-once.html", here), show(renderThanks({ kind: "once", cents: 2500, name: "Anna", livemode: true }, PORTAL.live).html));
}
