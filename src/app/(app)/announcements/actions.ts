"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord, notifyPermission } from "@/lib/server/notify";

const schema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(3, "Titel zu kurz").max(150),
  content: z.string().trim().min(3, "Inhalt fehlt").max(8000),
  priority: z.enum(["NORMAL", "IMPORTANT", "CRITICAL"]).default("NORMAL"),
  pinned: z.coerce.boolean().default(false),
  notifyDiscord: z.coerce.boolean().default(false),
  publishedAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().optional(),
});

export const saveAnnouncement = secureAction("announcements.manage", schema, async (input, user) => {
  if (input.expiresAt && input.publishedAt && input.expiresAt <= input.publishedAt) throw new ActionError(t("Ablaufdatum muss nach der Veröffentlichung liegen."));
  const existing = input.id ? await db.announcement.findUnique({ where: { id: input.id } }) : null;
  if (input.id && !existing) throw new ActionError(t("Ankündigung nicht gefunden."));
  const data = {
    title: input.title, content: input.content, priority: input.priority, pinned: input.pinned, notifyDiscord: input.notifyDiscord,
    publishedAt: input.publishedAt ?? existing?.publishedAt ?? new Date(), expiresAt: input.expiresAt ?? null,
  };
  const a = await db.$transaction(async (tx) => {
    const saved = existing
      ? await tx.announcement.update({ where: { id: existing.id }, data })
      : await tx.announcement.create({ data: { ...data, authorId: user.id, reads: { create: { userId: user.id } } } });
    await recordEvent(
      {
        type: existing ? "announcement_updated" : "announcement_created", category: "communication", module: "Ankündigungen", actor: actorOf(user), source: "WEB",
        summary: t("Ankündigung „{0}“ {1}", saved.title, existing ? "bearbeitet" : t("veröffentlicht")), report: !existing,
        audit: { action: existing ? "update" : "create", entityType: "Announcement", entityId: saved.id, newValue: { title: saved.title, priority: saved.priority, pinned: saved.pinned } },
      },
      tx,
    );
    if (!existing) await notifyPermission("announcements.view", { type: "announcement", title: t("Neue Ankündigung: {0}", saved.title), link: `/announcements#${saved.id}` }, user.id, tx);
    return saved;
  });
  if (!existing && a.notifyDiscord) await enqueueDiscord("announcement.post", { announcementId: a.id }, `announcement:${a.id}`);
  return { ok: true, message: existing ? t("Ankündigung aktualisiert.") : t("Ankündigung veröffentlicht.") };
});

export const deleteAnnouncement = secureAction("announcements.manage", z.object({ id: z.string() }), async ({ id }, user) => {
  const a = await db.announcement.findUnique({ where: { id } });
  if (!a) throw new ActionError(t("Ankündigung nicht gefunden."));
  await db.$transaction(async (tx) => {
    await tx.announcement.delete({ where: { id } });
    await recordEvent({ type: "announcement_deleted", category: "communication", module: "Ankündigungen", actor: actorOf(user), source: "WEB", report: false, summary: t("Ankündigung „{0}“ gelöscht", a.title), audit: { action: "delete", entityType: "Announcement", entityId: id, oldValue: { title: a.title } } }, tx);
  });
  return { ok: true, message: t("Ankündigung gelöscht.") };
});

export const markAnnouncementRead = secureAction("announcements.view", z.object({ ids: z.array(z.string()).max(100) }), async ({ ids }, user) => {
  if (!ids.length) return { ok: true };
  await db.announcementRead.createMany({ data: ids.map((announcementId) => ({ announcementId, userId: user.id })), skipDuplicates: true });
  return { ok: true };
});
