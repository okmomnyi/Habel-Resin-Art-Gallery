import "server-only";

import { createHash } from "node:crypto";
import { Prisma } from "@/generated/prisma";
import { prisma } from "@/lib/db";
import { enforceRateLimit, type RateLimitStore } from "@/lib/security/rate-limit";

const WINDOW_LIMIT = 50_000;
const buckets = new Map<string, { count: number; resetAt: number }>();
let postgresOperations = 0;

/** Local-only fallback for development and isolated unit tests. Production always uses PostgreSQL. */
const memoryStore: RateLimitStore = {
  async increment(key, windowMs) {
    const now = Date.now();
    let bucketKey = key;
    if (!buckets.has(bucketKey) && buckets.size >= WINDOW_LIMIT) {
      for (const [storedKey, value] of buckets) if (value.resetAt <= now) buckets.delete(storedKey);
      if (buckets.size >= WINDOW_LIMIT) bucketKey = "__identity_rate_limit_overflow__";
    }
    const previous = buckets.get(bucketKey);
    const bucket = !previous || previous.resetAt <= now ? { count: 1, resetAt: now + windowMs } : { count: previous.count + 1, resetAt: previous.resetAt };
    buckets.set(bucketKey, bucket);
    if (buckets.size > WINDOW_LIMIT) for (const [storedKey, value] of buckets) if (value.resetAt <= now) buckets.delete(storedKey);
    return bucket;
  },
};

/** One PostgreSQL upsert is the atomic increment boundary across all app instances. */
const postgresStore: RateLimitStore = {
  async increment(key, windowMs) {
    const storageKey = createHash("sha256").update(key).digest("hex");
    try {
      const rows = await prisma.$queryRaw<Array<{ count: number; resetAt: bigint }>>(Prisma.sql`
        INSERT INTO "rate_limit_buckets" ("key", "count", "reset_at", "updated_at")
        VALUES (${storageKey}, 1, CURRENT_TIMESTAMP + (${windowMs} * INTERVAL '1 millisecond'), CURRENT_TIMESTAMP)
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE WHEN "rate_limit_buckets"."reset_at" <= CURRENT_TIMESTAMP THEN 1 ELSE "rate_limit_buckets"."count" + 1 END,
          "reset_at" = CASE WHEN "rate_limit_buckets"."reset_at" <= CURRENT_TIMESTAMP THEN CURRENT_TIMESTAMP + (${windowMs} * INTERVAL '1 millisecond') ELSE "rate_limit_buckets"."reset_at" END,
          "updated_at" = CURRENT_TIMESTAMP
        RETURNING "count", (EXTRACT(EPOCH FROM "reset_at") * 1000)::bigint AS "resetAt"
      `);
      const row = rows[0];
      if (!row) throw new Error("RATE_LIMIT_ROW_MISSING");
      postgresOperations++;
      if (postgresOperations % 1000 === 0) {
        await prisma.$executeRaw(Prisma.sql`DELETE FROM "rate_limit_buckets" WHERE "reset_at" < CURRENT_TIMESTAMP - INTERVAL '24 hours'`);
      }
      return { count: row.count, resetAt: Number(row.resetAt) };
    } catch (cause) {
      console.error("Shared rate limiter is unavailable", cause instanceof Error ? cause.message : "unknown error");
      throw new RateLimitStoreUnavailableError();
    }
  },
};

export class RateLimitStoreUnavailableError extends Error {
  readonly code = "RATE_LIMIT_STORE_UNAVAILABLE";
  constructor() { super("Shared rate limiting is unavailable"); this.name = "RateLimitStoreUnavailableError"; }
}

export async function rateLimitIdentity(key: string, policy: { limit: number; windowMs: number }) {
  const store = process.env.NODE_ENV === "production" ? postgresStore : memoryStore;
  await enforceRateLimit(store, key, policy);
}

export function requestClientKey(request: Request): string {
  // Deployment must only forward this header from a trusted reverse proxy.
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (forwarded || request.headers.get("x-real-ip") || "unknown").slice(0, 100);
}
