"use server";

import { revalidatePath } from "next/cache";
import { t } from "@/lib/i18n";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { notifyPermission, notifyUsers } from "@/lib/server/notify";
import { LABELS, displayName, fmtDate } from "@/lib/format";

const requestSchema = z
  .object({
    type: z.enum(["VACATION", "SICK", "OTHER"]),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    reason: z.string().trim().max(1000).optional(),
    userId: z.string().optional(),
  })
  .refine((v) => v.endDate >= v.startDate, { message: "Das Enddatum muss nach dem Startdatum liegen.", path: ["endDate"] });

export const requestAbsence = secureAction(["absences.request", "absences.manage"], requestSchema, async (input, user) => {
  // Fremde Abwesenheiten eintragen nur mit absences.manage
  const targetId = input.userId && input.userId !== user.id ? input.userId : user.id;
  if (targetId !== user.id && !hasPerm(user, "absences.manage")) throw new ActionError(t("Keine Berechtigung, Abwesenheiten für andere einzutragen."));
  const target = await db.user.findUnique({ where: { id: targetId } });
  if (!target) throw new ActionError(t("Benutzer nicht gefunden."));

  const overlap = await db.absence.findFirst({
    where: { userId: targetId, status: { in: ["PENDING", "APPROVED"] }, startDate: { lte: input.endDate }, endDate: { gte: input.startDate } },
  });
  if (overlap) throw new ActionError(t("Für diesen Zeitraum existiert bereits eine Abwesenheit."));

  // Krankmeldungen und von Management eingetragene Abwesenheiten gelten sofort als genehmigt
  const autoApprove = input.type === "SICK" || (targetId !== user.id && hasPerm(user, "absences.manage"));
  const name = displayName(target);

  await db.$transaction(async (tx) => {
    const a = await tx.absence.create({
      data: {
        userId: targetId, type: input.type, startDate: input.startDate, endDate: input.endDate, reason: input.reason,
        status: autoApprove ? "APPROVED" : "PENDING", ...(autoApprove ? { reviewerId: user.id, reviewedAt: new Date() } : {}),
      },
    });
    await recordEvent(
      {
        type: input.type === "SICK" ? "sick_reported" : "absence_requested", category: "absences", module: "Abwesenheiten", actor: actorOf(user), source: "WEB",
        summary: `${LABELS.absenceType[input.type]}: ${name}, ${fmtDate(input.startDate)} – ${fmtDate(input.endDate)}${autoApprove ? "" : t(" (Antrag)")}`,
        fields: [{ name: t("Mitglied"), value: name }, { name: t("Zeitraum"), value: `${fmtDate(input.startDate)} – ${fmtDate(input.endDate)}` }, { name: t("Art"), value: LABELS.absenceType[input.type] }],
        audit: { action: "create", entityType: "Absence", entityId: a.id, targetUserId: targetId, newValue: { type: input.type, start: input.startDate, end: input.endDate, status: a.status } },
      },
      tx,
    );
    await notifyPermission(
      "absences.manage",
      { type: "absence", title: autoApprove ? `${name}: ${LABELS.absenceType[input.type]} eingetragen` : t("Neuer Abwesenheitsantrag von {0}", name), body: `${fmtDate(input.startDate)} – ${fmtDate(input.endDate)}`, link: "/team/absences" },
      user.id,
      tx,
    );
  });
  revalidatePath("/team/absences");
  return { ok: true, message: autoApprove ? t("Abwesenheit eingetragen.") : t("Antrag gestellt – die Teamleitung wird benachrichtigt.") };
});

export const reviewAbsence = secureAction(
  "absences.manage",
  z.object({ id: z.string(), decision: z.enum(["APPROVED", "REJECTED"]), note: z.string().trim().max(500).optional() }),
  async ({ id, decision, note }, user) => {
    const a = await db.absence.findUnique({ where: { id }, include: { user: true } });
    if (!a) throw new ActionError(t("Antrag nicht gefunden."));
    if (a.status !== "PENDING") throw new ActionError(t("Dieser Antrag wurde bereits bearbeitet."));
    const name = displayName(a.user);
    await db.$transaction(async (tx) => {
      await tx.absence.update({ where: { id }, data: { status: decision, reviewerId: user.id, reviewedAt: new Date(), reviewNote: note } });
      await recordEvent(
        {
          type: decision === "APPROVED" ? "absence_approved" : "absence_rejected", category: "absences", module: "Abwesenheiten", actor: actorOf(user), source: "WEB",
          severity: decision === "APPROVED" ? "SUCCESS" : "WARNING",
          summary: t("Abwesenheit von {0} {1} ({2} – {3})", name, decision === "APPROVED" ? "genehmigt" : "abgelehnt", fmtDate(a.startDate), fmtDate(a.endDate)),
          fields: [{ name: t("Mitglied"), value: name }, { name: t("Entscheidung"), value: LABELS.absenceStatus[decision] }],
          audit: { action: "review", entityType: "Absence", entityId: id, targetUserId: a.userId, oldValue: { status: a.status }, newValue: { status: decision, note } },
        },
        tx,
      );
      await notifyUsers([a.userId], { type: "absence", title: t("Dein Abwesenheitsantrag wurde {0}", decision === "APPROVED" ? "genehmigt" : "abgelehnt"), body: note, link: "/team/absences" }, tx);
    });
    revalidatePath("/team/absences");
    return { ok: true, message: decision === "APPROVED" ? t("Genehmigt.") : t("Abgelehnt.") };
  },
);

export const cancelAbsence = secureAction(["absences.request", "absences.manage"], z.object({ id: z.string() }), async ({ id }, user) => {
  const a = await db.absence.findUnique({ where: { id }, include: { user: true } });
  if (!a) throw new ActionError(t("Eintrag nicht gefunden."));
  if (a.userId !== user.id && !hasPerm(user, "absences.manage")) throw new ActionError(t("Keine Berechtigung."));
  if (a.status === "CANCELLED") return { ok: true };
  await db.$transaction(async (tx) => {
    await tx.absence.update({ where: { id }, data: { status: "CANCELLED" } });
    await recordEvent(
      {
        type: "absence_cancelled", category: "absences", module: "Abwesenheiten", actor: actorOf(user), source: "WEB", report: false,
        summary: t("Abwesenheit von {0} storniert", displayName(a.user)), audit: { action: "cancel", entityType: "Absence", entityId: id, targetUserId: a.userId, oldValue: { status: a.status } },
      },
      tx,
    );
  });
  revalidatePath("/team/absences");
  return { ok: true, message: t("Storniert.") };
});
