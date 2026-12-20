/** Kein „server-only“: der Bot liest die Wartungen ebenfalls (Discord-Kanal für Wartungsarbeiten). */
import { mainDb } from "@/lib/server/db";
import { parseMaintenances, type Maintenance } from "@/lib/status/maintenance";

/** Wartungen liegen als Liste in der Hauptdatenbank (Setting „status:maintenance“) – für alle Server gleich. */
export const MAINTENANCE_KEY = "status:maintenance";

export async function loadMaintenances(): Promise<Maintenance[]> {
  const row = await mainDb.setting.findUnique({ where: { key: MAINTENANCE_KEY } });
  return parseMaintenances(row?.value);
}

export async function saveMaintenances(list: Maintenance[], userId?: string) {
  const value = list as unknown as object;
  await mainDb.setting.upsert({ where: { key: MAINTENANCE_KEY }, create: { key: MAINTENANCE_KEY, value, updatedById: userId }, update: { value, updatedById: userId } });
}
