import { db } from "./db";

export type CachedChannel = { id: string; name: string; type: "text" | "category" | "voice" | "forum" | "announcement" | "other"; parentId: string | null };
export type CachedRole = { id: string; name: string; color: string; position: number; managed: boolean };

/** Vom Bot zwischengespeicherte Kanäle/Rollen des konfigurierten Servers (für Auswahlfelder). */
export async function loadGuildCache() {
  const settings = await db.discordSettings.findUnique({ where: { id: "default" } });
  const guildId = settings?.guildId ?? process.env.DISCORD_GUILD_ID ?? null;
  const guild = guildId ? await db.discordGuild.findUnique({ where: { id: guildId } }) : null;
  return {
    settings,
    guildId,
    guild: guild ? { id: guild.id, name: guild.name, iconUrl: guild.iconUrl, memberCount: guild.memberCount, updatedAt: guild.updatedAt } : null,
    channels: (guild?.channels as CachedChannel[] | null) ?? [],
    roles: ((guild?.roles as CachedRole[] | null) ?? []).filter((r) => !r.managed && r.name !== "@everyone").sort((a, b) => b.position - a.position),
  };
}
