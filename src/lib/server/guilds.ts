import "server-only";
import { t } from "@/lib/i18n";
import { mainDb as db } from "@/lib/server/db";
import type { DiscordGuildAccess } from "@/lib/auth/discord-oauth";

/** Rolle für Konten, die über die Discord-Anmeldung entstehen: keine Team-Rechte, nur eigene Server. */
export const SERVER_ADMIN_ROLE = "Server-Admin";

export async function serverAdminRoleId() {
  const r = await db.role.upsert({
    where: { name: SERVER_ADMIN_ROLE },
    create: { name: SERVER_ADMIN_ROLE, color: "#94a3b8", position: 1, description: t("Über Discord angemeldet – verwaltet nur eigene Server.") },
    update: {},
    select: { id: true },
  });
  return r.id;
}

/** Server-Liste eines Nutzers ersetzen (nach jeder Discord-Anmeldung). */
export async function saveUserGuilds(userId: string, guilds: DiscordGuildAccess[]) {
  await db.$transaction([
    db.userGuild.deleteMany({ where: { userId } }),
    db.userGuild.createMany({
      data: guilds.map((g) => ({ userId, guildId: g.id, name: g.name.slice(0, 200), iconHash: g.iconHash, isOwner: g.isOwner, canManage: g.canManage })),
      skipDuplicates: true,
    }),
  ]);
}

/** Darf der Nutzer diesen Server verwalten? (laut letzter Discord-Anmeldung) */
export async function managedGuild(userId: string, guildId: string) {
  return db.userGuild.findFirst({ where: { userId, guildId, canManage: true } });
}

export { botAvatarUrl, BOT_INVITE_PERMISSIONS, guildIconUrl, inviteUrl } from "@/lib/discord-guilds";
