"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { loadModule } from "@/lib/server/bot-modules";
import { reviewNo } from "@/lib/reviews";

const PERM = ["bot.configure", "bot.moderate"] as const;

/** Panel im Bewertungskanal posten bzw. aktualisieren */
export const publishReviewPanel = secureAction("bot.configure", z.object({}), async () => {
  const m = await loadModule("reviews");
  if (!m.config.channelId) throw new ActionError(t("Bitte zuerst einen Bewertungskanal wählen und speichern."));
  if (!m.enabled) throw new ActionError(t("Bitte das Modul zuerst aktivieren."));
  await enqueueDiscord("review.panel", { moveToBottom: true }, `review-panel:${Math.floor(Date.now() / 5000)}`);
  return { ok: true, message: t("Der Bot postet das Bewertungs-Panel.") };
});

/** Antwort des Teams und/oder Ausblenden – der Bot aktualisiert die Nachricht */
export const updateReview = secureAction(
  [...PERM],
  z.object({ id: z.string(), staffReply: z.string().trim().max(1000).optional(), hidden: z.boolean() }),
  async ({ id, staffReply, hidden }, user) => {
    const r = await db.review.findUnique({ where: { id } });
    if (!r) throw new ActionError(t("Bewertung nicht gefunden."));
    await db.review.update({ where: { id }, data: { staffReply: staffReply || null, hidden } });
    await enqueueDiscord("review.render", { reviewId: id }, `review-render:${id}:${Date.now()}`);
    await recordEvent({
      type: "review_moderated", category: "communication", module: "Bewertungen", actor: actorOf(user), source: "WEB", report: false,
      summary: t("Bewertung {0} {1}", reviewNo(r.number), hidden ? "ausgeblendet" : staffReply ? "beantwortet" : "aktualisiert"),
      audit: { action: "update", entityType: "Review", entityId: id, oldValue: { hidden: r.hidden, staffReply: r.staffReply }, newValue: { hidden, staffReply: staffReply || null } },
    });
    return { ok: true, message: hidden ? t("Bewertung ausgeblendet.") : t("Gespeichert – der Bot aktualisiert die Nachricht.") };
  },
);

export const deleteReview = secureAction([...PERM], z.object({ id: z.string() }), async ({ id }, user) => {
  const r = await db.review.findUnique({ where: { id } });
  if (!r) throw new ActionError(t("Bewertung nicht gefunden."));
  await db.review.delete({ where: { id } });
  await enqueueDiscord("review.delete", { channelId: r.channelId, messageId: r.messageId }, `review-del:${id}`);
  await recordEvent({ type: "review_deleted", category: "communication", module: "Bewertungen", actor: actorOf(user), source: "WEB", report: false, summary: t("Bewertung {0} gelöscht", reviewNo(r.number)), audit: { action: "delete", entityType: "Review", entityId: id, oldValue: { rating: r.rating, userTag: r.userTag } } });
  return { ok: true, message: t("Bewertung gelöscht. Die Person kann danach neu bewerten.") };
});
