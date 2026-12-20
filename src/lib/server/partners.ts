import "server-only";
import { mainDb } from "@/lib/server/db";
import { PARTNERS_KEY, parsePartners, type Partner } from "@/lib/site/partners";

/** Partner liegen für alle Server gemeinsam in der Hauptdatenbank (Setting „site:partners“). */
export async function loadPartners(): Promise<Partner[]> {
  const row = await mainDb.setting.findUnique({ where: { key: PARTNERS_KEY } }).catch(() => null);
  return parsePartners(row?.value);
}

export async function loadVisiblePartners() {
  return (await loadPartners()).filter((p) => p.enabled);
}

export async function savePartners(list: Partner[], userId?: string) {
  const value = list as unknown as object;
  await mainDb.setting.upsert({ where: { key: PARTNERS_KEY }, create: { key: PARTNERS_KEY, value, updatedById: userId }, update: { value, updatedById: userId } });
}
