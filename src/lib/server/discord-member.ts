/**
 * Prüft über die Discord-API (mit dem Bot-Token), ob eine Discord-ID Mitglied des hinterlegten Servers ist.
 * Läuft im Web-Server – der Bot-Prozess wird dafür nicht gebraucht.
 */
import { db } from "./db";
import { t } from "@/lib/i18n";
import { decryptSecret } from "./crypto";

export type GuildMemberInfo = { id: string; username: string; displayName: string };

export class DiscordCheckUnavailable extends Error {}

async function botToken() {
  const s = await db.discordSettings.findFirst({ select: { botTokenEnc: true, guildId: true } });
  let token: string | null = null;
  if (s?.botTokenEnc) { try { token = decryptSecret(s.botTokenEnc); } catch { token = null; } }
  token ??= process.env.DISCORD_BOT_TOKEN ?? null;
  const guildId = s?.guildId ?? process.env.DISCORD_GUILD_ID ?? null;
  if (!token || !guildId) throw new DiscordCheckUnavailable(t("Discord-Bot ist nicht eingerichtet."));
  return { token, guildId };
}

/** Mitglied → Name und Anzeigename; kein Mitglied (oder unbekannte ID) → null. Andere Fehler → DiscordCheckUnavailable. */
export async function fetchGuildMember(discordId: string): Promise<GuildMemberInfo | null> {
  if (!/^\d{17,20}$/.test(discordId)) return null;
  const { token, guildId } = await botToken();
  const res = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${discordId}`, {
    headers: { Authorization: `Bot ${token}`, "User-Agent": "QwickDeskBot (https://qwickdesk.de, 1.0)" },
    signal: AbortSignal.timeout(8_000),
    cache: "no-store",
  }).catch(() => { throw new DiscordCheckUnavailable(t("Discord ist gerade nicht erreichbar.")); });
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new DiscordCheckUnavailable(t("Discord antwortet mit Status {0}.", res.status));
  const m = (await res.json()) as { nick?: string | null; user?: { id: string; username: string; global_name?: string | null } };
  if (!m.user) return null;
  return { id: m.user.id, username: m.user.username, displayName: m.nick || m.user.global_name || m.user.username };
}
