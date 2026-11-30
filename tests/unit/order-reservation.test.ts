import assert from "node:assert/strict";
import test from "node:test";
import { cartQuantityLimit, getPendingOrderExpiry, reservationDeadline } from "../../src/modules/orders/reservation.ts";

test("the payment window ends at exactly ten minutes, even for older longer or missing deadlines", () => {
  const createdAt = new Date("2026-11-28T12:00:00.000Z");
  for (const expiresAt of [null, getPendingOrderExpiry(createdAt), new Date("2026-11-28T12:30:00Z")]) {
    const deadline = reservationDeadline({ createdAt, expiresAt });
    assert.equal(deadline.toISOString(), "2026-11-28T12:10:00.000Z");
    assert(deadline > new Date("2026-11-28T12:09:59.999Z"));
    assert(deadline <= new Date("2026-11-28T12:10:00.000Z"));
  }
  const earlier = new Date("2026-11-28T12:04:00Z");
  assert.equal(reservationDeadline({ createdAt, expiresAt: earlier }).getTime(), earlier.getTime());
});

test("cart quantities cannot exceed remaining units or the checkout line limit", () => {
  assert.equal(cartQuantityLimit(0), 0);
  assert.equal(cartQuantityLimit(1), 1);
  assert.equal(cartQuantityLimit(80), 20);
  assert.equal(cartQuantityLimit(null), 20);
});
