import assert from "node:assert/strict";
import test from "node:test";
import { registrationResultMessage } from "../../src/modules/identity/registration-outcome.ts";

test("signup response says when a new account and activation email were created", () => {
  assert.match(registrationResultMessage({ status: "created", emailDelivery: "sent" }), /account was created.*activation email was sent/i);
});

test("signup response distinguishes an existing verified account from a new one", () => {
  const message = registrationResultMessage({ status: "already_registered", emailDelivery: "not_attempted" });
  assert.match(message, /already exists/i);
  assert.match(message, /no new account was created/i);
  assert.match(message, /no activation email was sent/i);
});

test("signup response reports activation delivery failures accurately", () => {
  assert.match(registrationResultMessage({ status: "created", emailDelivery: "failed" }), /account was created, but we could not send/i);
  assert.match(registrationResultMessage({ status: "verification_resent", emailDelivery: "sent" }), /fresh activation email/i);
});
