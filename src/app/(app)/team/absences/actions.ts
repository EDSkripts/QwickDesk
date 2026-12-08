"use server";

import { revalidatePath } from "next/cache";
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
  if (targetId !== user.id && !hasPerm(user, "absences.manage")) throw new ActionError("Keine Berechtigung, Abwesenheiten für andere einzutragen.");
  const target = await db.user.findUnique({ where: { id: targetId } });
  if (!target) throw new ActionError("Benutzer nicht gefunden.");

  const overlap = await db.absence.findFirst({
    where: { userId: targetId, status: { in: ["PENDING", "APPROVED"] }, startDate: { lte: input.endDate }, endDate: { gte: input.startDate } },
  });
  if (overlap) throw new ActionError("Für diesen Zeitraum existiert bereits eine Abwesenheit.");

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
        summary: `${LABELS.absenceType[input.type]}: ${name}, ${fmtDate(input.startDate)} – ${fmtDate(input.endDate)}${autoApprove ? "" : " (Antrag)"}`,
        fields: [{ name: "Mitglied", value: name }, { name: "Zeitraum", value: `${fmtDate(input.startDate)} – ${fmtDate(input.endDate)}` }, { name: "Art", value: LABELS.absenceType[input.type] }],
        audit: { action: "create", entityType: "Absence", entityId: a.id, targetUserId: targetId, newValue: { type: input.type, start: input.startDate, end: input.endDate, status: a.status } },
      },
      tx,
    );
    await notifyPermission(
      "absences.manage",
      { type: "absence", title: autoApprove ? `${name}: ${LABELS.absenceType[input.type]} eingetragen` : `Neuer Abwesenheitsantrag von ${name}`, body: `${fmtDate(input.startDate)} – ${fmtDate(input.endDate)}`, link: "/team/absences" },
      user.id,
      tx,
    );
  });
  revalidatePath("/team/absences");
  return { ok: true, message: autoApprove ? "Abwesenheit eingetragen." : "Antrag gestellt – die Teamleitung wird benachrichtigt." };
});

export const reviewAbsence = secureAction(
  "absences.manage",
  z.object({ id: z.string(), decision: z.enum(["APPROVED", "REJECTED"]), note: z.string().trim().max(500).optional() }),
  async ({ id, decision, note }, user) => {
    const a = await db.absence.findUnique({ where: { id }, include: { user: true } });
    if (!a) throw new ActionError("Antrag nicht gefunden.");
    if (a.status !== "PENDING") throw new ActionError("Dieser Antrag wurde bereits bearbeitet.");
    const name = displayName(a.user);
    await db.$transaction(async (tx) => {
      await tx.absence.update({ where: { id }, data: { status: decision, reviewerId: user.id, reviewedAt: new Date(), reviewNote: note } });
      await recordEvent(
        {
          type: decision === "APPROVED" ? "absence_approved" : "absence_rejected", category: "absences", module: "Abwesenheiten", actor: actorOf(user), source: "WEB",
          severity: decision === "APPROVED" ? "SUCCESS" : "WARNING",
          summary: `Abwesenheit von ${name} ${decision === "APPROVED" ? "genehmigt" : "abgelehnt"} (${fmtDate(a.startDate)} – ${fmtDate(a.endDate)})`,
          fields: [{ name: "Mitglied", value: name }, { name: "Entscheidung", value: LABELS.absenceStatus[decision] }],
          audit: { action: "review", entityType: "Absence", entityId: id, targetUserId: a.userId, oldValue: { status: a.status }, newValue: { status: decision, note } },
        },
        tx,
      );
      await notifyUsers([a.userId], { type: "absence", title: `Dein Abwesenheitsantrag wurde ${decision === "APPROVED" ? "genehmigt" : "abgelehnt"}`, body: note, link: "/team/absences" }, tx);
    });
    revalidatePath("/team/absences");
    return { ok: true, message: decision === "APPROVED" ? "Genehmigt." : "Abgelehnt." };
  },
);

export const cancelAbsence = secureAction(["absences.request", "absences.manage"], z.object({ id: z.string() }), async ({ id }, user) => {
  const a = await db.absence.findUnique({ where: { id }, include: { user: true } });
  if (!a) throw new ActionError("Eintrag nicht gefunden.");
  if (a.userId !== user.id && !hasPerm(user, "absences.manage")) throw new ActionError("Keine Berechtigung.");
  if (a.status === "CANCELLED") return { ok: true };
  await db.$transaction(async (tx) => {
    await tx.absence.update({ where: { id }, data: { status: "CANCELLED" } });
    await recordEvent(
      {
        type: "absence_cancelled", category: "absences", module: "Abwesenheiten", actor: actorOf(user), source: "WEB", report: false,
        summary: `Abwesenheit von ${displayName(a.user)} storniert`, audit: { action: "cancel", entityType: "Absence", entityId: id, targetUserId: a.userId, oldValue: { status: a.status } },
      },
      tx,
    );
  });
  revalidatePath("/team/absences");
  return { ok: true, message: "Storniert." };
});
