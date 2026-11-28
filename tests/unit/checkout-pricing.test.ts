import assert from "node:assert/strict";
import test from "node:test";
import { allocateAmount, calculateCheckoutTotals, calculateDiscount } from "../../src/modules/checkout/pricing.ts";

test("percentage and fixed discounts cap at eligible amount", () => {
  assert.equal(calculateDiscount(10_000n, { kind: "PERCENTAGE", valueBasisPoints: 1500 }), 1_500n);
  assert.equal(calculateDiscount(500n, { kind: "FIXED_AMOUNT", value: 800n }), 500n);
});

test("proportional allocations preserve every cent", () => {
  assert.deepEqual(allocateAmount(10n, [1n, 1n, 1n]), [4n, 3n, 3n]);
  assert.equal(allocateAmount(0n, [0n, 0n]).reduce((sum, item) => sum + item, 0n), 0n);
});

test("checkout totals extract inclusive VAT and add exclusive VAT", () => {
  assert.deepEqual(calculateCheckoutTotals({ subtotal: 10_000n, discount: 0n, shipping: 0n, vatRateBasisPoints: 1600, vatRegistered: true, pricesInclusive: true }), {
    taxableAmount: 10_000n, taxAmount: 1_379n, total: 10_000n,
  });
  assert.deepEqual(calculateCheckoutTotals({ subtotal: 10_000n, discount: 1_000n, shipping: 500n, vatRateBasisPoints: 1600, vatRegistered: true, pricesInclusive: false }), {
    taxableAmount: 9_500n, taxAmount: 1_520n, total: 11_020n,
  });
});

test("unregistered business does not expose or add VAT", () => {
  assert.deepEqual(calculateCheckoutTotals({ subtotal: 10_000n, discount: 1_000n, shipping: 500n, vatRateBasisPoints: 1600, vatRegistered: false, pricesInclusive: false }), {
    taxableAmount: 9_500n, taxAmount: 0n, total: 9_500n,
  });
});
