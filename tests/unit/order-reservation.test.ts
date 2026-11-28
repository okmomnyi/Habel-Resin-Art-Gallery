import assert from "node:assert/strict";
import test from "node:test";
import { getPendingOrderExpiry } from "../../src/modules/orders/reservation.ts";

test("pending order expiry defaults to a 30-minute hold", () => {
  const now = new Date("2026-11-28T12:00:00.000Z");
  assert.equal(getPendingOrderExpiry(now, undefined).toISOString(), "2026-11-28T12:30:00.000Z");
});

test("pending order expiry honors valid configured windows", () => {
  const now = new Date("2026-11-28T12:00:00.000Z");
  assert.equal(getPendingOrderExpiry(now, "45").toISOString(), "2026-11-28T12:45:00.000Z");
});

test("pending order expiry rejects unsafe windows", () => {
  const now = new Date("2026-11-28T12:00:00.000Z");
  for (const value of ["4", "1441", "invalid"]) assert.throws(() => getPendingOrderExpiry(now, value), /CHECKOUT_RESERVATION_WINDOW_INVALID/);
});
