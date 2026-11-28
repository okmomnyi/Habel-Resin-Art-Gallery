export interface RateLimitStore {
  /** Atomically increments a key and returns count and reset epoch (ms). */
  increment(key: string, windowMs: number): Promise<{ count: number; resetAt: number }>;
}

export class RateLimitExceededError extends Error {
  readonly code = "RATE_LIMITED";
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super("Too many requests");
    this.name = "RateLimitExceededError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Shared-store based limiter. Production should inject Redis/database atomic implementation. */
export async function enforceRateLimit(
  store: RateLimitStore,
  key: string,
  options: { limit: number; windowMs: number; now?: number },
): Promise<void> {
  if (!Number.isSafeInteger(options.limit) || options.limit < 1 || !Number.isSafeInteger(options.windowMs) || options.windowMs < 1) {
    throw new RangeError("Invalid rate limit policy");
  }
  const result = await store.increment(key, options.windowMs);
  if (result.count > options.limit) {
    throw new RateLimitExceededError(Math.max(1, Math.ceil((result.resetAt - (options.now ?? Date.now())) / 1000)));
  }
}
