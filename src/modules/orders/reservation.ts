export const RESERVATION_MS = 10 * 60_000;
export const MAX_CHECKOUT_QUANTITY = 20;

export function getPendingOrderExpiry(now = new Date()): Date {
  return new Date(now.getTime() + RESERVATION_MS);
}

/** Cap pre-existing reservations too, including orders without a stored deadline. */
export function reservationDeadline(order: { createdAt: Date; expiresAt: Date | null }): Date {
  const maximum = getPendingOrderExpiry(order.createdAt);
  return order.expiresAt && order.expiresAt < maximum ? order.expiresAt : maximum;
}

export function cartQuantityLimit(available: number | null | undefined): number {
  return Math.min(available ?? MAX_CHECKOUT_QUANTITY, MAX_CHECKOUT_QUANTITY);
}
