import "server-only";
import { db } from "./db";
import { displayName } from "@/lib/format";
import { visibleChannels } from "@/lib/chat";

export { visibleChannels };


/** Kanal nur liefern, wenn der Nutzer ihn sehen darf. */
export const findVisibleChannel = (id: string, userId: string) => db.chatChannel.findFirst({ where: { id, ...visibleChannels(userId) } });

export const chatInclude = { author: { select: { id: true, username: true, firstName: true, lastName: true, avatarPath: true, role: { select: { color: true, name: true } } } } } as const;
type Row = Awaited<ReturnType<typeof loadRows>>[number];
const loadRows = (where: object, take: number) => db.chatMessage.findMany({ where, include: chatInclude, orderBy: { createdAt: "desc" }, take });

export type ChatMsg = {
  id: string; body: string; createdAt: string; editedAt: string | null; deleted: boolean;
  author: { id: string; name: string; username: string; hasAvatar: boolean; color: string; role: string } | null;
};

export function toChatMsg(m: Row): ChatMsg {
  return {
    id: m.id, body: m.deletedAt ? "" : m.body, createdAt: m.createdAt.toISOString(), editedAt: m.editedAt?.toISOString() ?? null, deleted: !!m.deletedAt,
    author: m.author ? { id: m.author.id, name: displayName(m.author), username: m.author.username, hasAvatar: !!m.author.avatarPath, color: m.author.role.color, role: m.author.role.name } : null,
  };
}

/** Letzte Nachrichten eines Kanals (älteste zuerst) – optional vor einem Zeitpunkt (ältere nachladen). */
export async function recentMessages(channelId: string, before?: Date, take = 80) {
  const rows = await loadRows({ channelId, ...(before ? { createdAt: { lt: before } } : {}) }, take);
  return rows.reverse().map(toChatMsg);
}

/** Alles, was seit `since` neu ist oder geändert/gelöscht wurde. */
export async function changesSince(channelId: string, since: Date) {
  const rows = await db.chatMessage.findMany({
    where: { channelId, OR: [{ createdAt: { gt: since } }, { editedAt: { gt: since } }, { deletedAt: { gt: since } }] },
    include: chatInclude, orderBy: { createdAt: "asc" }, take: 200,
  });
  return rows.map(toChatMsg);
}

/** Ungelesene Nachrichten pro Kanal (eigene zählen nicht). Ohne Lesestand gilt das Kontoalter als Start. */
export async function unreadByChannel(userId: string) {
  const [channels, reads, user] = await Promise.all([
    db.chatChannel.findMany({ where: visibleChannels(userId), select: { id: true } }),
    db.chatRead.findMany({ where: { userId } }),
    db.user.findUnique({ where: { id: userId }, select: { createdAt: true } }),
  ]);
  const map = new Map(reads.map((r) => [r.channelId, r.lastReadAt]));
  const counts = await Promise.all(channels.map((c) => db.chatMessage.count({
    where: { channelId: c.id, deletedAt: null, authorId: { not: userId }, createdAt: { gt: map.get(c.id) ?? user?.createdAt ?? new Date(0) } },
  })));
  return Object.fromEntries(channels.map((c, i) => [c.id, counts[i]])) as Record<string, number>;
}

export async function chatUnreadTotal(userId: string) {
  return Object.values(await unreadByChannel(userId)).reduce((a, b) => a + b, 0);
}

export type ChatLast = { body: string; author: string | null; mine: boolean; createdAt: string; deleted: boolean };

/** Letzte Nachricht pro sichtbarem Kanal – für die Chatliste (Vorschau + Uhrzeit). */
export async function lastByChannel(userId: string) {
  const channels = await db.chatChannel.findMany({ where: visibleChannels(userId), select: { id: true } });
  const rows = await Promise.all(channels.map((c) => db.chatMessage.findFirst({ where: { channelId: c.id }, orderBy: { createdAt: "desc" }, include: chatInclude })));
  const out: Record<string, ChatLast> = {};
  channels.forEach((c, i) => {
    const m = rows[i];
    if (m) out[c.id] = { body: m.deletedAt ? "" : m.body.slice(0, 140), author: m.author ? displayName(m.author) : null, mine: m.authorId === userId, createdAt: m.createdAt.toISOString(), deleted: !!m.deletedAt };
  });
  return out;
}

/** Bis wann mindestens eine andere Person den Kanal gelesen hat (für die Lesehäkchen). */
export async function readUpTo(channelId: string, userId: string) {
  const r = await db.chatRead.findFirst({ where: { channelId, userId: { not: userId } }, orderBy: { lastReadAt: "desc" }, select: { lastReadAt: true } });
  return r?.lastReadAt.toISOString() ?? null;
}
