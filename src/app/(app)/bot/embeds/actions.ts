"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import type { Prisma } from "@/generated/prisma/client";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { embedDataSchema, hasEmbedContent } from "@/lib/bot/embed-data";

const snowflake = z.string().regex(/^\d{17,20}$/, "Ungültige Discord-ID");

export const saveEmbed = secureAction(
  "bot.configure",
  z.object({ id: z.string().optional(), name: z.string().trim().min(2).max(60), channelId: snowflake.nullable(), data: embedDataSchema, send: z.boolean().default(false) }),
  async ({ id, name, channelId, data, send }, user) => {
    if (!hasEmbedContent(data) && !data.content) throw new ActionError(t("Die Nachricht ist leer."));
    if (send && !channelId) throw new ActionError(t("Bitte einen Kanal wählen."));
    const json = data as Prisma.InputJsonValue;
    const existing = id ? await db.embedMessage.findUnique({ where: { id } }) : null;
    // Kanalwechsel nach dem Senden → neue Nachricht im neuen Kanal
    const resetMessage = existing?.messageId && existing.channelId !== channelId;
    const e = id
      ? await db.embedMessage.update({ where: { id }, data: { name, channelId, data: json, ...(resetMessage ? { messageId: null, sentAt: null } : {}) } })
      : await db.embedMessage.create({ data: { name, channelId, data: json } });
    if (send || (e.messageId && !resetMessage)) await enqueueDiscord("embed.send", { embedId: e.id }, `embed-send:${e.id}:${Math.floor(Date.now() / 5_000)}`);
    await recordEvent({
      type: send ? "embed_sent" : "embed_saved", category: "communication", module: "Embed-Nachrichten", actor: actorOf(user), source: "WEB", report: send,
      summary: send ? t("Embed „{0}“ wird in Discord gesendet", name) : t("Embed „{0}“ gespeichert", name),
      audit: { action: id ? "update" : "create", entityType: "EmbedMessage", entityId: e.id, newValue: json },
    });
    return { ok: true, message: send ? (e.messageId ? t("Die Nachricht in Discord wird aktualisiert.") : t("Wird gesendet, sobald der Bot online ist.")) : e.messageId ? t("Gespeichert – die gesendete Nachricht wird aktualisiert.") : t("Gespeichert."), data: { id: e.id } };
  },
);

export const deleteEmbed = secureAction("bot.configure", z.object({ id: z.string(), deleteMessage: z.boolean() }), async ({ id, deleteMessage }, user) => {
  const e = await db.embedMessage.findUnique({ where: { id } });
  if (!e) throw new ActionError(t("Nicht gefunden."));
  await db.embedMessage.delete({ where: { id } });
  if (deleteMessage && e.channelId && e.messageId) await enqueueDiscord("message.delete", { channelId: e.channelId, messageId: e.messageId }, `msg-delete:${e.messageId}`);
  await recordEvent({ type: "embed_deleted", category: "communication", module: "Embed-Nachrichten", actor: actorOf(user), source: "WEB", report: false, summary: t("Embed „{0}“ gelöscht", e.name), audit: { action: "delete", entityType: "EmbedMessage", entityId: id } });
  return { ok: true, message: t("Gelöscht.") };
});
