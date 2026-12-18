import type { Client, Guild } from "discord.js";
import { mainDb as db } from "@/lib/server/db";

/**
 * Server-Liste für den Mehr-Server-Betrieb: Der Bot trägt jeden Server ein, auf dem er ist,
 * und markiert Server, die er verlassen hat (Daten bleiben erhalten). Das Dashboard liest daraus,
 * ob „Verwalten“ oder „Einladen“ angezeigt wird.
 */
function data(g: Guild) {
  return { name: g.name, iconHash: g.icon ?? null, ownerId: g.ownerId ?? null, memberCount: g.memberCount ?? 0, leftAt: null };
}

/** Nur der Hauptprozess (ohne TENANT_GUILD) führt die Server-Liste. */
export const isRegistry = !process.env.TENANT_GUILD;

export async function upsertGuild(g: Guild) {
  if (!isRegistry) return;
  await db.guild.upsert({ where: { id: g.id }, create: { id: g.id, ...data(g) }, update: data(g) });
}

export async function markLeft(guildId: string) {
  if (!isRegistry) return;
  await db.guild.updateMany({ where: { id: guildId, leftAt: null }, data: { leftAt: new Date() } });
}

/** Beim Start: alle aktuellen Server eintragen, alle anderen als verlassen markieren. */
export async function syncAll(client: Client) {
  if (!isRegistry) return 0;
  const ids = [...client.guilds.cache.keys()];
  for (const g of client.guilds.cache.values()) await upsertGuild(g);
  await db.guild.updateMany({ where: { leftAt: null, id: { notIn: ids.length ? ids : ["-"] } }, data: { leftAt: new Date() } });
  return ids.length;
}

/** Server-ID eines Discord-Ereignis-Arguments (Nachricht, Mitglied, Kanal, Interaktion, Rolle …). */
export function guildOf(x: unknown): string | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as { guildId?: unknown; guild?: { id?: unknown }; constructor?: { name?: string }; id?: unknown };
  if (typeof o.guildId === "string") return o.guildId;
  if (o.guild && typeof o.guild.id === "string") return o.guild.id;
  if (o.constructor?.name === "Guild" && typeof o.id === "string") return o.id;
  return undefined;
}
