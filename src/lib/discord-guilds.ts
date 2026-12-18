/** Reine Hilfsfunktionen für Discord-Server (ohne Datenbank, auch im Test nutzbar). */

/** Discord-Rechte: ADMINISTRATOR (0x8) oder SERVER VERWALTEN (0x20) */
export function canManageGuild(permissions: string | number | undefined, owner: boolean) {
  if (owner) return true;
  const p = BigInt(permissions ?? 0);
  return (p & BigInt(0x8)) === BigInt(0x8) || (p & BigInt(0x20)) === BigInt(0x20);
}

export function guildIconUrl(id: string, hash: string | null | undefined, size = 128) {
  return hash ? `https://cdn.discordapp.com/icons/${id}/${hash}.${hash.startsWith("a_") ? "gif" : "png"}?size=${size}` : null;
}

export function botAvatarUrl(userId: string, hash: string | null | undefined, size = 128) {
  return hash ? `https://cdn.discordapp.com/avatars/${userId}/${hash}.${hash.startsWith("a_") ? "gif" : "png"}?size=${size}` : null;
}

/** Rechte des Bots beim Einladen: Administrator-frei, aber alles, was die Module brauchen. */
export const BOT_INVITE_PERMISSIONS = "1426888977654";

export function inviteUrl(clientId: string, guildId?: string) {
  const q = new URLSearchParams({ client_id: clientId, scope: "bot applications.commands", permissions: BOT_INVITE_PERMISSIONS });
  if (guildId) { q.set("guild_id", guildId); q.set("disable_guild_select", "true"); }
  return `https://discord.com/oauth2/authorize?${q.toString()}`;
}
