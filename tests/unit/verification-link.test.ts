import assert from "node:assert/strict";
import test from "node:test";
import { emailVerificationUrl } from "../../src/modules/identity/verification-link.ts";

test("email activation points to the configured app and keeps the token out of the request URL", () => {
  const url = new URL(emailVerificationUrl("https://habelarts.kelvinmomanyi.me", "opaque-token_123"));

  assert.equal(url.origin, "https://habelarts.kelvinmomanyi.me");
  assert.equal(url.pathname, "/auth/verify-email");
  assert.equal(url.search, "");
  assert.equal(url.hash, "#token=opaque-token_123");
});

test("email activation safely encodes token characters in the fragment", () => {
  const url = new URL(emailVerificationUrl("http://localhost:3000", "token with/slash"));

  assert.equal(url.origin, "http://localhost:3000");
  assert.equal(new URLSearchParams(url.hash.slice(1)).get("token"), "token with/slash");
});
