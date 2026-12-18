import type { Client, Guild } from "discord.js";
import { db } from "@/lib/server/db";

/**
 * Server-Liste für den Mehr-Server-Betrieb: Der Bot trägt jeden Server ein, auf dem er ist,
 * und markiert Server, die er verlassen hat (Daten bleiben erhalten). Das Dashboard liest daraus,
 * ob „Verwalten“ oder „Einladen“ angezeigt wird.
 */
function data(g: Guild) {
  return { name: g.name, iconHash: g.icon ?? null, ownerId: g.ownerId ?? null, memberCount: g.memberCount ?? 0, leftAt: null };
}

export async function upsertGuild(g: Guild) {
  await db.guild.upsert({ where: { id: g.id }, create: { id: g.id, ...data(g) }, update: data(g) });
}

export async function markLeft(guildId: string) {
  await db.guild.updateMany({ where: { id: guildId, leftAt: null }, data: { leftAt: new Date() } });
}

/** Beim Start: alle aktuellen Server eintragen, alle anderen als verlassen markieren. */
export async function syncAll(client: Client) {
  const ids = [...client.guilds.cache.keys()];
  for (const g of client.guilds.cache.values()) await upsertGuild(g);
  await db.guild.updateMany({ where: { leftAt: null, id: { notIn: ids.length ? ids : ["-"] } }, data: { leftAt: new Date() } });
  return ids.length;
}
