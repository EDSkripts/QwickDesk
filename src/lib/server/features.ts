import "server-only";
import { mainDb } from "@/lib/server/db";
import { parseGuildFeatures, type GuildFeatureKey, type GuildFeatures } from "@/lib/platform-features";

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
