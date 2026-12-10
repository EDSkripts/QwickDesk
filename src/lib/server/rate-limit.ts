import { db } from "./db";

/**
 * Fixed-Window-Rate-Limiter auf Datenbankbasis – funktioniert über mehrere Instanzen hinweg
 * und überlebt Neustarts. Gibt false zurück, wenn das Limit überschritten ist.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<{ ok: boolean; retryAfter: number }> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSeconds * 1000);
  // Atomar hochzählen. MariaDB wertet die SET-Liste von links nach rechts aus: count wird mit dem alten resetAt verglichen.
  await db.$executeRaw`
    INSERT INTO RateLimitBucket (\`key\`, \`count\`, resetAt)
    VALUES (${key}, 1, ${resetAt})
    ON DUPLICATE KEY UPDATE
      \`count\` = IF(resetAt < ${now}, 1, \`count\` + 1),
      resetAt = IF(resetAt < ${now}, ${resetAt}, resetAt)`;
  const row = (await db.rateLimitBucket.findUnique({ where: { key } }))!;
  const retryAfter = Math.max(0, Math.ceil((new Date(row.resetAt).getTime() - now.getTime()) / 1000));
  return { ok: row.count <= limit, retryAfter };
}

export async function cleanupRateLimits() {
  await db.rateLimitBucket.deleteMany({ where: { resetAt: { lt: new Date() } } });
}
