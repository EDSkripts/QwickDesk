import { db } from "./db";

/**
 * Fixed-Window-Rate-Limiter auf Datenbankbasis – funktioniert über mehrere Instanzen hinweg
 * und überlebt Neustarts. Gibt false zurück, wenn das Limit überschritten ist.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<{ ok: boolean; retryAfter: number }> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSeconds * 1000);
  const rows = await db.$queryRaw<{ count: number; resetAt: Date }[]>`
    INSERT INTO "RateLimitBucket" ("key", "count", "resetAt")
    VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimitBucket"."resetAt" < ${now} THEN 1 ELSE "RateLimitBucket"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimitBucket"."resetAt" < ${now} THEN ${resetAt} ELSE "RateLimitBucket"."resetAt" END
    RETURNING "count", "resetAt"`;
  const row = rows[0];
  const retryAfter = Math.max(0, Math.ceil((new Date(row.resetAt).getTime() - now.getTime()) / 1000));
  return { ok: row.count <= limit, retryAfter };
}

export async function cleanupRateLimits() {
  await db.rateLimitBucket.deleteMany({ where: { resetAt: { lt: new Date() } } });
}
