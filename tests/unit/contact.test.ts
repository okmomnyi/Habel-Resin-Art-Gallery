import assert from "node:assert/strict";
import { test } from "node:test";
import { ContactDeliveryError, contactMessage } from "../../src/modules/communications/contact.ts";

const enquiry = { name: "Gallery visitor", email: "visitor@example.invalid", message: "Can the tray read <Gather> & have a gold edge?" };

test("queued contact mail goes to the configured studio, with escaped HTML and visitor reply-to", t => {
  const previous = process.env.CONTACT_RECIPIENT_EMAIL;
  t.after(() => { if (previous === undefined) delete process.env.CONTACT_RECIPIENT_EMAIL; else process.env.CONTACT_RECIPIENT_EMAIL = previous; });
  process.env.CONTACT_RECIPIENT_EMAIL = "studio@example.invalid";
  const mail = contactMessage({ ...enquiry, to: "other@example.invalid" });
  assert.equal(mail.to, process.env.CONTACT_RECIPIENT_EMAIL);
  assert.equal(mail.replyTo, enquiry.email);
  assert.ok(mail.textContent.includes(enquiry.message));
  assert.match(mail.htmlContent, /&lt;Gather&gt; &amp;/);
  assert(!mail.htmlContent.includes("<Gather>"));
  assert.throws(() => contactMessage({ ...enquiry, message: " " }), { name: "ZodError" });
  delete process.env.CONTACT_RECIPIENT_EMAIL;
  assert.throws(() => contactMessage(enquiry), e => e instanceof ContactDeliveryError && e.status === 503);
});
