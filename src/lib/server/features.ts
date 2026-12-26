import "server-only";
import { t } from "@/lib/i18n";
import { mainDb } from "@/lib/server/db";
import { ActionError } from "@/lib/auth/action";
import { isLockedModuleKey, lockedModulesFor, parseGuildFeatures, type GuildFeatureKey, type GuildFeatures, type LockedModuleKey } from "@/lib/platform-features";

/** Freigeschaltete Bereiche eines Servers (Hauptdatenbank). */
export async function guildFeatures(guildId: string): Promise<GuildFeatures> {
  const g = await mainDb.guild.findUnique({ where: { id: guildId }, select: { features: true } });
  return parseGuildFeatures(g?.features);
}

export async function hasGuildFeature(guildId: string, key: GuildFeatureKey) {
  return !!(await guildFeatures(guildId))[key];
}

export async function setGuildFeature(guildId: string, key: GuildFeatureKey, enabled: boolean) {
  const g = await mainDb.guild.findUnique({ where: { id: guildId }, select: { features: true } });
  if (!g) return null;
  const next: GuildFeatures = { ...parseGuildFeatures(g.features) };
  if (enabled) next[key] = true;
  else delete next[key];
  await mainDb.guild.update({ where: { id: guildId }, data: { features: next } });
  return next;
}

/** Mehrere Bereiche auf einmal setzen (z. B. „alle Module freischalten“). */
export async function setGuildFeatures(guildId: string, keys: GuildFeatureKey[], enabled: boolean) {
  const g = await mainDb.guild.findUnique({ where: { id: guildId }, select: { features: true } });
  if (!g) return null;
  const next: GuildFeatures = { ...parseGuildFeatures(g.features) };
  for (const k of keys) {
    if (enabled) next[k] = true;
    else delete next[k];
  }
  await mainDb.guild.update({ where: { id: guildId }, data: { features: next } });
  return next;
}

/**
 * QwickDesk-Team: Rolle in der Hauptverwaltung mit „platform.manage“ (Team-Anmeldung).
 * Bewusst nicht die Rolle im gewählten Server – dort sind Server-Besitzer selbst Admin.
 */
export async function isPlatformAdmin(userId: string) {
  const u = await mainDb.user.findUnique({
    where: { id: userId },
    select: { status: true, role: { select: { permissions: { where: { permissionKey: "platform.manage" }, select: { permissionKey: true } } } } },
  });
  return u?.status === "ACTIVE" && !!u.role?.permissions.length;
}

/**
 * Gesperrte Module eines Servers („In Arbeit“). Ohne Server (Hauptverwaltung) ist nichts gesperrt.
 */
export async function lockedModules(guildId: string | null | undefined): Promise<LockedModuleKey[]> {
  if (!guildId) return [];
  return lockedModulesFor(await guildFeatures(guildId));
}

/** Für Server-Aktionen: bricht ab, wenn das Modul auf diesem Server noch nicht freigeschaltet ist. */
export async function assertModuleUnlocked(guildId: string | null | undefined, key: string) {
  if (!isLockedModuleKey(key)) return;
  if ((await lockedModules(guildId)).includes(key)) throw new ActionError(t("Dieses Modul ist noch in Arbeit und für deinen Server noch nicht freigeschaltet."));
}
