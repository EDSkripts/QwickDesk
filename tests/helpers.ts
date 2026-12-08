import { db } from "@/lib/server/db";

/** Integrationstests nur, wenn eine Datenbank erreichbar ist (lokal: npm run db:local). */
export const dbAvailable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);
