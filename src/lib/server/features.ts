import "server-only";
import { mainDb } from "@/lib/server/db";

/**
 * Plattform-Funktionen, die erst freigeschaltet werden müssen („In Arbeit“).
 * Gespeichert in der Hauptdatenbank – gilt für alle Server.
 */
export type Features = { customBot: boolean };
const KEY = "features";
const DEFAULTS: Features = { customBot: false };

export async function getFeatures(): Promise<Features> {
  const row = await mainDb.setting.findUnique({ where: { key: KEY } });
  return { ...DEFAULTS, ...((row?.value as Partial<Features> | null) ?? {}) };
}

export async function setFeature<K extends keyof Features>(key: K, value: Features[K], userId: string) {
  const next = { ...(await getFeatures()), [key]: value };
  await mainDb.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: next, updatedById: userId }, update: { value: next, updatedById: userId } });
  return next;
}

/**
 * Plattform-Admin: Rolle in der Hauptverwaltung mit „Einstellungen verwalten“.
 * Bewusst nicht die Rolle im gewählten Server – dort sind Server-Besitzer selbst Admin.
 */
export async function isPlatformAdmin(userId: string) {
  const u = await mainDb.user.findUnique({
    where: { id: userId },
    select: { role: { select: { permissions: { where: { permissionKey: "settings.manage" }, select: { permissionKey: true } } } } },
  });
  return !!u?.role?.permissions.length;
}
