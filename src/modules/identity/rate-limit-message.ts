export function rateLimitRetryMessage(retryAfterHeader: string | null): string {
  const seconds = Number(retryAfterHeader);
  if (!Number.isFinite(seconds) || seconds < 1) return "Too many requests. Please wait a little before trying again.";
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many signup attempts. Please wait about ${minutes} ${minutes === 1 ? "minute" : "minutes"} before trying again.`;
}
