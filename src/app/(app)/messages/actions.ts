"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { notifyUsers } from "@/lib/server/notify";
import { rateLimit } from "@/lib/server/rate-limit";

export const sendMessage = secureAction(
  "messages.use",
  z.object({
    recipientIds: z.union([z.string(), z.array(z.string())]).transform((v) => [...new Set(Array.isArray(v) ? v : [v])]).pipe(z.array(z.string()).min(1, "Empfänger wählen").max(50)),
    subject: z.string().trim().min(1, "Betreff fehlt").max(150),
    body: z.string().trim().min(1, "Nachricht ist leer").max(8000),
    important: z.coerce.boolean().default(false),
  }),
  async (input, user) => {
    const rl = await rateLimit(`msg:${user.id}`, 30, 600);
    if (!rl.ok) throw new ActionError(t("Zu viele Nachrichten in kurzer Zeit."));
    const recipients = await db.user.findMany({ where: { id: { in: input.recipientIds }, status: "ACTIVE" }, select: { id: true } });
    if (recipients.length !== input.recipientIds.length) throw new ActionError(t("Mindestens ein Empfänger ist nicht (mehr) aktiv."));
    await db.$transaction(async (tx) => {
      await tx.internalMessage.createMany({
        data: recipients.map((r) => ({ senderId: user.id, recipientId: r.id, subject: input.subject, body: input.body, important: input.important })),
      });
      await notifyUsers(recipients.map((r) => r.id).filter((id) => id !== user.id), { type: "message", title: t("Nachricht von {0}", user.displayName), body: input.subject, link: "/messages" }, tx);
      await recordEvent(
        // Inhalt wird bewusst nicht protokolliert (Vertraulichkeit)
        { type: "message_sent", category: "communication", module: "Nachrichten", actor: actorOf(user), source: "WEB", report: false, summary: t("Interne Nachricht an {0} Empfänger", recipients.length), audit: { action: "send", entityType: "InternalMessage", newValue: { recipients: recipients.length } } },
        tx,
      );
    });
    return { ok: true, message: t("Nachricht gesendet.") };
  },
);

export const markMessageRead = secureAction("messages.use", z.object({ id: z.string(), read: z.boolean().default(true) }), async ({ id, read }, user) => {
  await db.internalMessage.updateMany({ where: { id, recipientId: user.id }, data: { readAt: read ? new Date() : null } });
  return { ok: true };
});

export const deleteMessage = secureAction("messages.use", z.object({ id: z.string() }), async ({ id }, user) => {
  const m = await db.internalMessage.findUnique({ where: { id } });
  if (!m || (m.recipientId !== user.id && m.senderId !== user.id)) throw new ActionError(t("Nachricht nicht gefunden."));
  const data = { ...(m.recipientId === user.id ? { deletedByRecipient: true } : {}), ...(m.senderId === user.id ? { deletedBySender: true } : {}) };
  const u = await db.internalMessage.update({ where: { id }, data });
  // Wenn beide Seiten gelöscht haben → endgültig entfernen
  if ((u.deletedByRecipient && (u.deletedBySender || !u.senderId))) await db.internalMessage.delete({ where: { id } });
  return { ok: true, message: t("Nachricht gelöscht.") };
});
