import type { Client, Guild } from "discord.js";
import { t } from "@/lib/i18n";
import type { DiscordSettings as DiscordSettingsRow } from "@/generated/prisma/client";

/** Wie von db geliefert: Rollenlisten als string[] (siehe stringLists in lib/server/db.ts). */
type DiscordSettings = Omit<DiscordSettingsRow, "supportRoleIds" | "teamRoleIds" | "applicationPingRoleIds"> & { supportRoleIds: string[]; teamRoleIds: string[]; applicationPingRoleIds: string[] };
import { db } from "@/lib/server/db";
import { setProcessLocale } from "@/lib/i18n/register";
import { decryptSecret } from "@/lib/server/crypto";

/** Laufzeitkontext des Bots: Client + gecachte Einstellungen aus der Datenbank. */
export const ctx: { client: Client | null; settings: DiscordSettings | null } = { client: null, settings: null };

export async function reloadSettings() {
  ctx.settings = await db.discordSettings.findUnique({ where: { id: "default" } });
  setProcessLocale(ctx.settings?.botLocale);
  return ctx.settings;
}

export function settings(): DiscordSettings {
  if (!ctx.settings) throw new Error(t("Discord-Einstellungen nicht geladen"));
  return ctx.settings;
}

export function guildId() {
  return ctx.settings?.guildId ?? process.env.DISCORD_GUILD_ID ?? null;
}

/** Token: im Dashboard verschlüsselt gespeichert hat Vorrang, sonst DISCORD_BOT_TOKEN. */
export async function resolveToken() {
  const s = await reloadSettings();
  // Mehr-Server-Betrieb: der Server-Dienst übergibt den Token (QwickDesk-Bot oder eigener Bot des Servers)
  if (process.env.TENANT_BOT_TOKEN) return process.env.TENANT_BOT_TOKEN;
  if (s?.botTokenEnc) {
    try {
      return decryptSecret(s.botTokenEnc);
    } catch {
      console.error("[bot] Gespeicherter Token kann nicht entschlüsselt werden (APP_ENCRYPTION_KEY geändert?) – nutze DISCORD_BOT_TOKEN.");
    }
  }
  return process.env.DISCORD_BOT_TOKEN ?? null;
}

export async function getGuild(): Promise<Guild | null> {
  const id = guildId();
  if (!id || !ctx.client) return null;
  return ctx.client.guilds.cache.get(id) ?? (await ctx.client.guilds.fetch(id).catch(() => null));
}

export const BRAND = 0x3b82f6; // QwickDesk: Blau wie das Q im Logo
export const COLORS = { brand: 0x3f90ff, success: 0x2fc77a, warning: 0xf5a524, danger: 0xf0525f, neutral: 0x64748b, violet: 0xa78bfa } as const;
export const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
