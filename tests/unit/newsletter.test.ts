import assert from "node:assert/strict";
import test from "node:test";
import { createNewsletterUnsubscribeToken, readNewsletterUnsubscribeToken } from "../../src/modules/communications/newsletter.ts";

test("newsletter unsubscribe tokens are signed and reject tampering", () => {
  process.env.AUTH_SECRET = "unit-test-only-secret-with-more-than-32-characters";
  const token = createNewsletterUnsubscribeToken("ARTIST@example.com");
  assert.equal(readNewsletterUnsubscribeToken(token), "artist@example.com");
  assert.equal(readNewsletterUnsubscribeToken(`${token}x`), null);
  assert.equal(readNewsletterUnsubscribeToken("not-a-token"), null);
});
