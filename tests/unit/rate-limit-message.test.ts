import assert from "node:assert/strict";
import test from "node:test";
import { rateLimitRetryMessage } from "../../src/modules/identity/rate-limit-message.ts";

test("signup rate-limit message explains the wait from Retry-After", () => {
  assert.equal(rateLimitRetryMessage("1"), "Too many signup attempts. Please wait about 1 minute before trying again.");
  assert.equal(rateLimitRetryMessage("121"), "Too many signup attempts. Please wait about 3 minutes before trying again.");
});

test("signup rate-limit message stays useful when Retry-After is missing or invalid", () => {
  assert.equal(rateLimitRetryMessage(null), "Too many requests. Please wait a little before trying again.");
  assert.equal(rateLimitRetryMessage("invalid"), "Too many requests. Please wait a little before trying again.");
});
