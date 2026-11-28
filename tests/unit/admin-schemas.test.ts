import assert from "node:assert/strict";
import test from "node:test";
import { categoryCreateSchema, categoryPatchSchema, quoteCreateSchema } from "../../src/modules/admin/schemas.ts";

const quote = {
  description: "A custom resin artwork",
  amount: "0.00",
  deliveryAmount: "0.00",
  preparationDays: 14,
  deliveryTerms: "Courier delivery within Kenya",
  expiresAt: "2026-12-01T12:00:00.000Z",
};

test("quotation schema rejects zero-value artwork that cannot be paid for", () => {
  assert.equal(quoteCreateSchema.safeParse(quote).success, false);
});

test("quotation schema accepts a positive artwork amount", () => {
  assert.equal(quoteCreateSchema.safeParse({ ...quote, amount: "1.00" }).success, true);
});

test("collection status can be reactivated and empty edits are rejected", () => {
  assert.equal(categoryCreateSchema.parse({ name: "Ocean", slug: "ocean" }).isActive, true);
  assert.deepEqual(categoryPatchSchema.parse({ isActive: true }), { isActive: true });
  assert.equal(categoryPatchSchema.safeParse({}).success, false);
});
