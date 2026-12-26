import "server-only";
import { cache } from "react";
import { z } from "zod";
import { mainDb } from "@/lib/server/db";

/** Zugang zu QwickDesk, vom Team unter „Zugang“ gesteuert. Liegt in der Hauptdatenbank und gilt für alle Server. */
export const ACCESS_KEY = "platform:access";

export const accessSchema = z.object({
  /** Keine neuen Konten – vorhandene Nutzer melden sich weiter an */
  signupLocked: z.boolean().catch(false),
  /** Dashboard nur für das QwickDesk-Team; der Bot läuft weiter */
  maintenance: z.boolean().catch(false),
  /** Eigener Text im Wartungs-Banner der Startseite */
  message: z.string().max(500).catch(""),
});
export type AccessControl = z.infer<typeof accessSchema>;

export const parseAccess = (raw: unknown): AccessControl => accessSchema.parse(raw && typeof raw === "object" ? raw : {});

/** Pro Anfrage einmal gelesen, damit ein Umschalten sofort überall gilt. */
export const loadAccess = cache(async (): Promise<AccessControl> => {
  const row = await mainDb.setting.findUnique({ where: { key: ACCESS_KEY } });
  return parseAccess(row?.value);
});

export async function saveAccess(value: AccessControl, userId: string) {
  await mainDb.setting.upsert({ where: { key: ACCESS_KEY }, create: { key: ACCESS_KEY, value, updatedById: userId }, update: { value, updatedById: userId } });
}

/** Können sich gerade neue Nutzer registrieren? (Server-Einstellung, Sperre und Wartungsmodus) */
export async function signupOpen() {
  if (process.env.DISCORD_SIGNUP_ENABLED !== "true") return false;
  const a = await loadAccess();
  return !a.signupLocked && !a.maintenance;
}
