import assert from "node:assert/strict";
import { beforeEach, afterEach, test } from "node:test";
import { ContactDeliveryError, sendContactEnquiry } from "../../src/modules/communications/contact.ts";

const config = { BREVO_API_KEY: "test-key", BREVO_SENDER_EMAIL: "sender@example.com", CONTACT_RECIPIENT_EMAIL: "studio@example.com" };
const original = Object.fromEntries(Object.keys(config).map(key => [key, process.env[key]]));
beforeEach(() => { Object.assign(process.env, config); });
afterEach(() => {
  for (const [key, value] of Object.entries(original)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});

const enquiry = { name: "Gallery visitor", email: "visitor@example.com", message: "Can the tray read <Gather> & have a gold edge?" };

test("sends escaped branded HTML and original plain text to the studio with the visitor as reply-to", async t => {
  const provider = t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    assert.deepEqual(body.to, [{ email: config.CONTACT_RECIPIENT_EMAIL }]);
    assert.deepEqual(body.replyTo, { email: enquiry.email });
    assert.equal(body.sender.email, config.BREVO_SENDER_EMAIL);
    assert.ok(body.textContent.includes(enquiry.message));
    assert.equal(body.sender.name, "Habel Accessories");
    assert.match(body.htmlContent, /&lt;Gather&gt; &amp;/);
    assert.match(body.htmlContent, /\/brand\/monogram\.png/);
    assert(!body.htmlContent.includes("<Gather>"));
    return Response.json({ messageId: "test-message" }, { status: 201 });
  });
  await sendContactEnquiry({ ...enquiry, to: "other@example.com" });
  assert.equal(provider.mock.callCount(), 1);
});

test("rejects incomplete enquiries and missing configuration before contacting the provider", async t => {
  const provider = t.mock.method(globalThis, "fetch", () => { throw new Error("unexpected request"); });
  await assert.rejects(sendContactEnquiry({ ...enquiry, message: " " }), { name: "ZodError" });
  delete process.env.CONTACT_RECIPIENT_EMAIL;
  await assert.rejects(sendContactEnquiry(enquiry), e => e instanceof ContactDeliveryError && e.status === 503);
  assert.equal(provider.mock.callCount(), 0);
});

test("does not acknowledge delivery when the provider rejects the message", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429 }));
  await assert.rejects(sendContactEnquiry(enquiry), e => e instanceof ContactDeliveryError && e.status === 502);
});
