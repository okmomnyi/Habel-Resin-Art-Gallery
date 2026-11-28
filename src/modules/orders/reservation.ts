export const DEFAULT_RESERVATION_MINUTES = 30;

export function getPendingOrderExpiry(now = new Date(), configuredMinutes = process.env.CHECKOUT_RESERVATION_MINUTES): Date {
  const minutes = configuredMinutes === undefined || configuredMinutes.trim() === ""
    ? DEFAULT_RESERVATION_MINUTES
    : Number(configuredMinutes);
  if (!Number.isSafeInteger(minutes) || minutes < 5 || minutes > 24 * 60) {
    throw new Error("CHECKOUT_RESERVATION_WINDOW_INVALID");
  }
  return new Date(now.getTime() + minutes * 60_000);
}
