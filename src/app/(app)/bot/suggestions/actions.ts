"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { SUGGESTION_STATUS, suggestionNo } from "@/lib/suggestions";

const STATUS = z.enum(["OPEN", "REVIEW", "PLANNED", "ACCEPTED", "REJECTED", "DONE"]);

/** Status setzen und Antwort an die Community – Bot aktualisiert die Nachricht, schreibt in den Thread und benachrichtigt den Ersteller. */
export const decideSuggestion = secureAction(
  ["bot.configure", "bot.moderate"],
  z.object({ id: z.string(), status: STATUS, note: z.string().trim().max(1000).optional(), notify: z.boolean().default(true) }),
  async ({ id, status, note, notify }, user) => {
    const s = await db.suggestion.findUnique({ where: { id } });
    if (!s) throw new ActionError(t("Vorschlag nicht gefunden."));
    await db.suggestion.update({ where: { id }, data: { status, staffNote: note || null, decidedByTag: user.displayName, decidedAt: new Date() } });
    await enqueueDiscord("suggestion.render", { suggestionId: id, notify }, `sugg-render:${id}:${Date.now()}`);
    await recordEvent({
      type: "suggestion_decided", category: "communication", module: "Vorschläge", actor: actorOf(user), source: "WEB", report: false,
      summary: t("Vorschlag {0} → {1}", suggestionNo(s.number), SUGGESTION_STATUS[status].label),
      audit: { action: "update", entityType: "Suggestion", entityId: id, oldValue: { status: s.status }, newValue: { status } },
    });
    return { ok: true, message: t("Status auf „{0}“ gesetzt.", SUGGESTION_STATUS[status].label) };
  },
);

export const deleteSuggestion = secureAction(["bot.configure", "bot.moderate"], z.object({ id: z.string() }), async ({ id }, user) => {
  const s = await db.suggestion.findUnique({ where: { id } });
  if (!s) throw new ActionError(t("Vorschlag nicht gefunden."));
  await db.suggestion.delete({ where: { id } });
  if (s.messageId || s.threadId) await enqueueDiscord("suggestion.delete", { channelId: s.channelId, messageId: s.messageId, threadId: s.threadId }, `sugg-del:${id}`);
  await recordEvent({ type: "suggestion_deleted", category: "communication", module: "Vorschläge", actor: actorOf(user), source: "WEB", report: false, summary: t("Vorschlag {0} gelöscht", suggestionNo(s.number)), audit: { action: "delete", entityType: "Suggestion", entityId: id } });
  return { ok: true, message: t("Vorschlag gelöscht.") };
});
