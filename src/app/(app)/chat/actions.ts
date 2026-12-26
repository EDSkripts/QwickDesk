"use server";

import { z } from "zod";
import { t as tt } from "@/lib/i18n";
import { revalidatePath } from "next/cache";
import { ActionError, secureAction } from "@/lib/auth/action";
import { hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { notifyUsers } from "@/lib/server/notify";
import { rateLimit } from "@/lib/server/rate-limit";
import { CHAT_MAX, extractMentions, mentionsEveryone } from "@/lib/chat";
import { chatInclude, findVisibleChannel, toChatMsg } from "@/lib/server/chat";

const body = z.string().trim().min(1, "Nachricht ist leer").max(CHAT_MAX, `Höchstens ${CHAT_MAX} Zeichen`);

export const sendChat = secureAction("messages.use", z.object({ channelId: z.string().min(1), body }), async ({ channelId, body }, user) => {
  const rl = await rateLimit(`chat:${user.id}`, 20, 30);
  if (!rl.ok) throw new ActionError(tt("Du schreibst gerade sehr schnell – bitte kurz warten."));
  const channel = await findVisibleChannel(channelId, user.id);
  if (!channel) throw new ActionError(tt("Kanal nicht gefunden."));
  const now = new Date();
  const msg = await db.chatMessage.create({ data: { channelId, authorId: user.id, body, createdAt: now }, include: chatInclude });
  await db.chatRead.upsert({ where: { userId_channelId: { userId: user.id, channelId } }, create: { userId: user.id, channelId, lastReadAt: now }, update: { lastReadAt: now } });

  // Erwähnungen → Benachrichtigung (Glocke)
  // In privaten Kanälen nur Mitglieder benachrichtigen – sonst erfährt jemand von einem Kanal, den er nicht sehen darf
  const team = await db.user.findMany({
    where: { status: "ACTIVE", id: { not: user.id }, ...(channel.private ? { chatMemberships: { some: { channelId } } } : {}) },
    select: { id: true, username: true },
  });
  const names = extractMentions(body, team.map((t) => t.username));
  const targets = mentionsEveryone(body) && hasPerm(user, "team.manage") ? team.map((t) => t.id) : team.filter((t) => names.includes(t.username)).map((t) => t.id);
  if (targets.length) {
    await notifyUsers(targets, { type: "chat", title: tt("{0} hat dich im Chat #{1} erwähnt", user.displayName, channel.name), body: body.slice(0, 140), link: `/chat?c=${channelId}` });
  }
  return { ok: true, data: toChatMsg(msg) };
});

export const editChat = secureAction("messages.use", z.object({ id: z.string(), body }), async ({ id, body }, user) => {
  const m = await db.chatMessage.findUnique({ where: { id } });
  if (!m || m.deletedAt || m.authorId !== user.id || !(await findVisibleChannel(m.channelId, user.id))) throw new ActionError(tt("Du kannst nur deine eigenen Nachrichten bearbeiten."));
  await db.chatMessage.update({ where: { id }, data: { body, editedAt: new Date() } });
  return { ok: true };
});

export const deleteChat = secureAction("messages.use", z.object({ id: z.string() }), async ({ id }, user) => {
  const m = await db.chatMessage.findUnique({ where: { id } });
  if (!m || m.deletedAt || !(await findVisibleChannel(m.channelId, user.id))) throw new ActionError(tt("Nachricht nicht gefunden."));
  if (m.authorId !== user.id && !hasPerm(user, "team.manage")) throw new ActionError(tt("Du kannst nur deine eigenen Nachrichten löschen."));
  await db.chatMessage.update({ where: { id }, data: { deletedAt: new Date(), body: "" } });
  return { ok: true, message: tt("Nachricht gelöscht.") };
});

const channelInput = z.object({
  name: z.string().trim().min(1, "Name fehlt").max(40).transform((s) => s.replace(/^#/, "")),
  description: z.string().trim().max(200).optional().transform((s) => s || null),
  private: z.boolean().default(false),
  memberIds: z.array(z.string().min(1)).max(500).default([]),
});

/** Mitgliederliste prüfen: nur aktive Teammitglieder, der Bearbeitende ist immer dabei. */
async function cleanMembers(ids: string[], selfId: string) {
  const valid = await db.user.findMany({ where: { id: { in: [...new Set([...ids, selfId])] }, status: "ACTIVE" }, select: { id: true } });
  return valid.map((u) => u.id);
}

export const createChannel = secureAction("team.manage", channelInput, async ({ memberIds, ...input }, user) => {
  const max = await db.chatChannel.aggregate({ _max: { position: true } });
  const members = input.private ? await cleanMembers(memberIds, user.id) : [];
  const c = await db.chatChannel.create({
    data: { ...input, position: (max._max.position ?? 0) + 1, members: { create: members.map((userId) => ({ userId })) } },
  });
  revalidatePath("/chat");
  return { ok: true, message: input.private ? tt("Privater Kanal #{0} angelegt – {1} Mitglieder.", c.name, members.length) : tt("Kanal #{0} angelegt.", c.name), data: c.id };
});

export const updateChannel = secureAction("team.manage", channelInput.extend({ id: z.string() }), async ({ id, memberIds, ...input }, user) => {
  // Bearbeiten darf nur, wer den Kanal auch sieht
  if (!(await findVisibleChannel(id, user.id))) throw new ActionError(tt("Kanal nicht gefunden."));
  if (input.private) {
    const publicLeft = await db.chatChannel.count({ where: { archived: false, private: false, id: { not: id } } });
    if (!publicLeft) throw new ActionError(tt("Mindestens ein Kanal muss für das ganze Team sichtbar bleiben."));
  }
  const members = input.private ? await cleanMembers(memberIds, user.id) : [];
  const before = new Set((await db.chatMember.findMany({ where: { channelId: id }, select: { userId: true } })).map((m) => m.userId));
  const added = members.filter((u) => !before.has(u));
  await db.$transaction([
    // Neu hinzugefügte Mitglieder starten ohne „ungelesen“-Berg aus dem alten Verlauf
    ...(added.length ? [db.chatRead.createMany({ data: added.map((userId) => ({ userId, channelId: id })), skipDuplicates: true })] : []),
    db.chatChannel.update({ where: { id }, data: input }),
    db.chatMember.deleteMany({ where: { channelId: id } }),
    ...(members.length ? [db.chatMember.createMany({ data: members.map((userId) => ({ channelId: id, userId })) })] : []),
  ]);
  revalidatePath("/chat");
  return { ok: true, message: input.private ? tt("Kanal gespeichert – sichtbar für {0} Mitglieder.", members.length) : tt("Kanal gespeichert – sichtbar für das ganze Team.") };
});

export const archiveChannel = secureAction("team.manage", z.object({ id: z.string() }), async ({ id }, user) => {
  const ch = await findVisibleChannel(id, user.id);
  if (!ch) throw new ActionError(tt("Kanal nicht gefunden."));
  if (!ch.private) {
    const left = await db.chatChannel.count({ where: { archived: false, private: false, id: { not: id } } });
    if (!left) throw new ActionError(tt("Der letzte öffentliche Kanal kann nicht entfernt werden."));
  }
  await db.chatChannel.update({ where: { id }, data: { archived: true } });
  revalidatePath("/chat");
  return { ok: true, message: tt("Kanal entfernt.") };
});
