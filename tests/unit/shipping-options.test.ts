import assert from "node:assert/strict";
import test from "node:test";
import { shippingCreateSchema, shippingPatchSchema } from "../../src/modules/shipping/admin-schemas.ts";

test("shipping choices validate codes, prices and optional delivery estimates", () => {
  const option = shippingCreateSchema.parse({ code: "nairobi_courier", name: "Courier · Nairobi", amount: "500.00", provider: "Manual booking", displayOrder: 0, isActive: true });
  assert.equal(option.code, "nairobi_courier");
  assert.equal(option.estimatedDays, undefined);
  assert.equal(shippingCreateSchema.parse({ ...option, code: "free_pickup", amount: "0", estimatedDays: 1 }).amount, "0");
});

test("shipping options reject invalid prices, non-positive estimates and empty updates", () => {
  const valid = { code: "nairobi", name: "Nairobi Courier", amount: "500", provider: "Studio courier", isActive: true, displayOrder: 0 };
  assert.equal(shippingCreateSchema.safeParse({ ...valid, amount: "-20" }).success, false);
  assert.equal(shippingCreateSchema.safeParse({ ...valid, estimatedDays: 0 }).success, false);
  assert.equal(shippingPatchSchema.safeParse({}).success, false);
});
