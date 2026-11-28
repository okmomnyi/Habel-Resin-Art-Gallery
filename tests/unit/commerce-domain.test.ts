import assert from "node:assert/strict";
import test from "node:test";
import { applyPercentDiscount, calculateVat, formatKes, multiplyKes, parseKes } from "../../src/modules/orders/money.ts";
import { transitionOrder } from "../../src/modules/orders/state.ts";
import { assertCanReserve, availableQuantity, inventorySelector } from "../../src/modules/inventory/domain.ts";
import { requireAdmin, requireOwner, AuthorizationError } from "../../src/lib/security/authorization.ts";
import { createHmac } from "node:crypto";
import { verifyHmacSha256 } from "../../src/lib/security/webhook-signature.ts";
import { enforceRateLimit, RateLimitExceededError } from "../../src/lib/security/rate-limit.ts";

test("KES arithmetic stays exact to cents", () => {
  const unit = parseKes("1234.50");
  assert.equal(formatKes(multiplyKes(unit, 3)), "3703.50");
  assert.equal(formatKes(applyPercentDiscount(parseKes("100.00"), 1250)), "12.50");
  assert.throws(() => parseKes("10.001"), RangeError);
});

test("VAT extraction and addition use integer minor units", () => {
  assert.equal(formatKes(calculateVat(parseKes("116.00"), 1600, true)), "16.00");
  assert.equal(formatKes(calculateVat(parseKes("100.00"), 1600, false)), "16.00");
});

test("inventory cannot reserve more than unreserved stock", () => {
  const stock = { quantityOnHand: 3, quantityReserved: 1 };
  assert.equal(availableQuantity(stock), 2);
  assert.doesNotThrow(() => assertCanReserve(stock, 2));
  assert.throws(() => assertCanReserve(stock, 3), /INSUFFICIENT_STOCK/);
});

test("base and variant inventory rows use their distinct XOR keys", () => {
  assert.deepEqual(inventorySelector("product-1"), { productId: "product-1", variantId: null });
  assert.deepEqual(inventorySelector("product-1", "variant-1"), { productId: null, variantId: "variant-1" });
});

test("order state machine rejects shortcuts", () => {
  assert.equal(transitionOrder("PENDING_PAYMENT", "CONFIRMED"), "CONFIRMED");
  assert.throws(() => transitionOrder("PENDING_PAYMENT", "DISPATCHED"), /Invalid order transition/);
});

test("admin and owner access fail closed without a verified second factor", () => {
  assert.throws(() => requireAdmin({ userId: "a", role: "ADMIN", secondFactorVerified: false }), AuthorizationError);
  assert.throws(() => requireOwner({ userId: "a", role: "CUSTOMER", secondFactorVerified: false }, "b"), AuthorizationError);
  assert.equal(requireAdmin({ userId: "a", role: "ADMIN", secondFactorVerified: true }).userId, "a");
});

test("webhook HMAC compares the untouched raw body and fails closed without secret", () => {
  const body = Buffer.from('{"status":"ok"}');
  const signature = createHmac("sha256", "secret").update(body).digest("hex");
  assert.equal(verifyHmacSha256(body, signature, "secret"), true);
  assert.equal(verifyHmacSha256(body, signature, undefined), false);
  assert.equal(verifyHmacSha256(Buffer.from("different"), signature, "secret"), false);
});

test("shared-store rate limit rejects requests beyond the configured window", async () => {
  let count = 0;
  const store = { increment: async () => ({ count: ++count, resetAt: 2000 }) };
  await enforceRateLimit(store, "login:hashed-ip", { limit: 1, windowMs: 1000, now: 1000 });
  await assert.rejects(() => enforceRateLimit(store, "login:hashed-ip", { limit: 1, windowMs: 1000, now: 1000 }), RateLimitExceededError);
});
