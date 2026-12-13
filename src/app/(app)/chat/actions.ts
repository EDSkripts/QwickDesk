"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { ActionError, secureAction } from "@/lib/auth/action";
import { hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { notifyUsers } from "@/lib/server/notify";
import { rateLimit } from "@/lib/server/rate-limit";
import { CHAT_MAX, extractMentions, mentionsEveryone } from "@/lib/chat";
import { chatInclude, toChatMsg } from "@/lib/server/chat";

const body = z.string().trim().min(1, "Nachricht ist leer").max(CHAT_MAX, `Höchstens ${CHAT_MAX} Zeichen`);

export const sendChat = secureAction("messages.use", z.object({ channelId: z.string().min(1), body }), async ({ channelId, body }, user) => {
  const rl = await rateLimit(`chat:${user.id}`, 20, 30);
  if (!rl.ok) throw new ActionError("Du schreibst gerade sehr schnell – bitte kurz warten.");
  const channel = await db.chatChannel.findFirst({ where: { id: channelId, archived: false } });
  if (!channel) throw new ActionError("Kanal nicht gefunden.");
  const now = new Date();
  const msg = await db.chatMessage.create({ data: { channelId, authorId: user.id, body, createdAt: now }, include: chatInclude });
  await db.chatRead.upsert({ where: { userId_channelId: { userId: user.id, channelId } }, create: { userId: user.id, channelId, lastReadAt: now }, update: { lastReadAt: now } });

  // Erwähnungen → Benachrichtigung (Glocke)
  const team = await db.user.findMany({ where: { status: "ACTIVE", id: { not: user.id } }, select: { id: true, username: true } });
  const names = extractMentions(body, team.map((t) => t.username));
  const targets = mentionsEveryone(body) && hasPerm(user, "team.manage") ? team.map((t) => t.id) : team.filter((t) => names.includes(t.username)).map((t) => t.id);
  if (targets.length) {
    await notifyUsers(targets, { type: "chat", title: `${user.displayName} hat dich im Chat #${channel.name} erwähnt`, body: body.slice(0, 140), link: `/chat?c=${channelId}` });
  }
  return { ok: true, data: toChatMsg(msg) };
});

export const editChat = secureAction("messages.use", z.object({ id: z.string(), body }), async ({ id, body }, user) => {
  const m = await db.chatMessage.findUnique({ where: { id } });
  if (!m || m.deletedAt || m.authorId !== user.id) throw new ActionError("Du kannst nur deine eigenen Nachrichten bearbeiten.");
  await db.chatMessage.update({ where: { id }, data: { body, editedAt: new Date() } });
  return { ok: true };
});

export const deleteChat = secureAction("messages.use", z.object({ id: z.string() }), async ({ id }, user) => {
  const m = await db.chatMessage.findUnique({ where: { id } });
  if (!m || m.deletedAt) throw new ActionError("Nachricht nicht gefunden.");
  if (m.authorId !== user.id && !hasPerm(user, "team.manage")) throw new ActionError("Du kannst nur deine eigenen Nachrichten löschen.");
  await db.chatMessage.update({ where: { id }, data: { deletedAt: new Date(), body: "" } });
  return { ok: true, message: "Nachricht gelöscht." };
});

const channelInput = z.object({
  name: z.string().trim().min(1, "Name fehlt").max(40).transform((s) => s.replace(/^#/, "")),
  description: z.string().trim().max(200).optional().transform((s) => s || null),
});

export const createChannel = secureAction("team.manage", channelInput, async (input) => {
  const max = await db.chatChannel.aggregate({ _max: { position: true } });
  const c = await db.chatChannel.create({ data: { ...input, position: (max._max.position ?? 0) + 1 } });
  revalidatePath("/chat");
  return { ok: true, message: `Kanal #${c.name} angelegt.`, data: c.id };
});

export const updateChannel = secureAction("team.manage", channelInput.extend({ id: z.string() }), async ({ id, ...input }) => {
  await db.chatChannel.update({ where: { id }, data: input });
  revalidatePath("/chat");
  return { ok: true, message: "Kanal gespeichert." };
});

export const archiveChannel = secureAction("team.manage", z.object({ id: z.string() }), async ({ id }) => {
  const left = await db.chatChannel.count({ where: { archived: false, id: { not: id } } });
  if (!left) throw new ActionError("Der letzte Kanal kann nicht entfernt werden.");
  await db.chatChannel.update({ where: { id }, data: { archived: true } });
  revalidatePath("/chat");
  return { ok: true, message: "Kanal entfernt." };
});
