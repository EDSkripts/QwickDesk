import type { ApplicationStatus, Source } from "@/generated/prisma/client";
import { db } from "@/lib/server/db";
import { recordEvent, type Actor } from "@/lib/server/events";
import { enqueueDiscord, notifyPermission, notifyUsers } from "@/lib/server/notify";
import { getSetting } from "@/lib/server/settings";
import { deleteStoredFile } from "@/lib/server/storage";
import { LABELS, applicationNo, displayName } from "@/lib/format";

/**
 * Bewerbungs-Service – gemeinsam genutzt von Web-Dashboard und Discord-Bot.
 * Datenschutz: Reports und Audit-Logs enthalten niemals Antworten der Bewerber (nur Nummer/Position/Status).
 */

export class ApplicationError extends Error {}

export const FINAL_STATUSES: ApplicationStatus[] = ["ACCEPTED", "REJECTED"];

/** Aktive Fragen für eine Position (allgemeine + positionsspezifische), sortiert */
export async function questionsFor(positionId: string) {
  return db.applicationQuestion.findMany({
    where: { active: true, OR: [{ positionId: null }, { positionId }] },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

export function validateAnswer(q: { label: string; type: string; required: boolean; options: string[]; minLength: number | null; maxLength: number | null }, raw: string | undefined) {
  const v = (raw ?? "").trim();
  if (!v) return q.required ? `„${q.label}“ ist ein Pflichtfeld.` : null;
  if (q.minLength && v.length < q.minLength) return `„${q.label}“: mindestens ${q.minLength} Zeichen.`;
  if (q.maxLength && v.length > q.maxLength) return `„${q.label}“: höchstens ${q.maxLength} Zeichen.`;
  if (q.type === "NUMBER" && !/^-?\d+([.,]\d+)?$/.test(v)) return `„${q.label}“ muss eine Zahl sein.`;
  if (q.type === "SELECT" && q.options.length && !q.options.some((o) => o.toLowerCase() === v.toLowerCase())) return `„${q.label}“: bitte eine der Optionen wählen (${q.options.join(", ")}).`;
  return null;
}

export async function submitApplication(input: {
  positionId: string; applicantName: string; applicantDiscordId?: string | null; applicantDiscordTag?: string | null;
  answers: Record<string, string>; source: Source;
  /** bereits gespeicherte Dateien (storeFile) – werden mit der Bewerbung verknüpft */
  attachments?: { storagePath: string; mimeType: string; size: number; filename: string }[];
}) {
  const position = await db.applicationPosition.findUnique({ where: { id: input.positionId } });
  if (!position || !position.active) throw new ApplicationError("Diese Position nimmt derzeit keine Bewerbungen an.");
  if (input.applicantDiscordId) {
    const open = await db.application.findFirst({
      where: { applicantDiscordId: input.applicantDiscordId, positionId: position.id, status: { in: ["NEW", "IN_REVIEW", "INTERVIEW", "ON_HOLD"] } },
    });
    if (open) throw new ApplicationError(`Du hast bereits eine offene Bewerbung (${applicationNo(open.number)}) für diese Position.`);
  }
  const questions = await questionsFor(position.id);
  for (const q of questions) {
    const err = validateAnswer(q, input.answers[q.id]);
    if (err) throw new ApplicationError(err);
  }

  const app = await db.$transaction(async (tx) => {
    const a = await tx.application.create({
      data: {
        positionId: position.id, applicantName: input.applicantName.slice(0, 100), applicantDiscordId: input.applicantDiscordId ?? null,
        applicantDiscordTag: input.applicantDiscordTag ?? null, source: input.source,
        answers: {
          create: questions
            .filter((q) => (input.answers[q.id] ?? "").trim())
            .map((q, i) => ({ questionId: q.id, questionLabel: q.label, value: input.answers[q.id]!.trim().slice(0, 4000), sortOrder: i })),
        },
        ...(input.attachments?.length ? { attachments: { create: input.attachments } } : {}),
      },
    });
    await recordEvent(
      {
        type: "application_received", category: "applications", module: "Bewerbungen", actor: { id: null, label: input.applicantName }, source: input.source,
        summary: `Neue Bewerbung ${applicationNo(a.number)} für ${position.name}`,
        fields: [{ name: "Bewerbung", value: applicationNo(a.number) }, { name: "Position", value: position.name }],
        audit: { action: "create", entityType: "Application", entityId: a.id, newValue: { number: a.number, position: position.name } },
      },
      tx,
    );
    await notifyPermission("applications.view", { type: "application", title: `Neue Bewerbung ${applicationNo(a.number)}`, body: position.name, link: `/applications/${a.number}` }, null, tx);
    return a;
  });
  // Ankündigung im Bewerbungskanal (Bot postet Embed mit Entscheidungs-Buttons)
  await enqueueDiscord("application.created", { applicationId: app.id }, `app-created:${app.id}`);
  return app;
}

export async function setApplicationStatus(input: { applicationId: string; status: ApplicationStatus; actor: Actor; source: Source; message?: string | null }) {
  const a = await db.application.findUnique({ where: { id: input.applicationId }, include: { jobPosition: true } });
  if (!a) throw new ApplicationError("Bewerbung nicht gefunden.");
  if (a.anonymizedAt) throw new ApplicationError("Diese Bewerbung wurde bereits anonymisiert.");
  if (a.status === input.status) return a;
  const final = FINAL_STATUSES.includes(input.status);
  const privacy = await getSetting("privacy");

  const updated = await db.$transaction(async (tx) => {
    const u = await tx.application.update({
      where: { id: a.id },
      data: {
        status: input.status,
        ...(final
          ? { decidedAt: new Date(), decidedById: input.actor.id ?? null, decision: input.message ?? null, retentionUntil: new Date(Date.now() + privacy.applicationRetentionDays * 86_400_000) }
          : { decidedAt: null, decidedById: null, retentionUntil: null }),
      },
    });
    await tx.applicationReview.create({
      data: { applicationId: a.id, authorId: input.actor.id ?? null, authorName: input.actor.label, type: "STATUS_CHANGE", fromStatus: a.status, toStatus: input.status, content: input.message ?? null, source: input.source },
    });
    await recordEvent(
      {
        type: input.status === "ACCEPTED" ? "application_accepted" : input.status === "REJECTED" ? "application_rejected" : "application_status",
        category: "applications", module: "Bewerbungen", actor: input.actor, source: input.source,
        severity: input.status === "ACCEPTED" ? "SUCCESS" : input.status === "REJECTED" ? "WARNING" : "INFO",
        summary: `${applicationNo(a.number)} (${a.jobPosition.name}): ${LABELS.applicationStatus[a.status]} → ${LABELS.applicationStatus[input.status]}`,
        fields: [{ name: "Bewerbung", value: applicationNo(a.number) }, { name: "Position", value: a.jobPosition.name }, { name: "Status", value: LABELS.applicationStatus[input.status] }],
        audit: { action: "status", entityType: "Application", entityId: a.id, oldValue: { status: a.status }, newValue: { status: input.status } },
      },
      tx,
    );
    if (a.assigneeId && a.assigneeId !== input.actor.id) {
      await notifyUsers([a.assigneeId], { type: "application", title: `${applicationNo(a.number)}: ${LABELS.applicationStatus[input.status]}`, link: `/applications/${a.number}` }, tx);
    }
    return u;
  });

  // Discord: Embed aktualisieren (immer, auch bei Discord-Quelle – Buttons ändern sich), Bewerber per DM informieren, Rolle vergeben
  await enqueueDiscord(
    "application.status",
    { applicationId: a.id, status: input.status, actor: input.actor.label, message: input.message ?? null, notifyApplicant: final || input.status === "INTERVIEW" },
    `app-status:${a.id}:${input.status}:${Date.now()}`,
  );
  return updated;
}

export async function addApplicationNote(input: { applicationId: string; content: string; actor: Actor; source: Source }) {
  return db.$transaction(async (tx) => {
    const r = await tx.applicationReview.create({
      data: { applicationId: input.applicationId, authorId: input.actor.id ?? null, authorName: input.actor.label, type: "NOTE", content: input.content.slice(0, 4000), source: input.source },
    });
    await recordEvent({ type: "application_note", category: "applications", module: "Bewerbungen", actor: input.actor, source: input.source, summary: "Notiz zu Bewerbung hinzugefügt", report: false, audit: { action: "note", entityType: "Application", entityId: input.applicationId } }, tx);
    return r;
  });
}

export async function assignApplication(input: { applicationId: string; assigneeId: string | null; actor: Actor; source: Source }) {
  const a = await db.application.findUnique({ where: { id: input.applicationId } });
  if (!a) throw new ApplicationError("Bewerbung nicht gefunden.");
  const assignee = input.assigneeId ? await db.user.findUnique({ where: { id: input.assigneeId } }) : null;
  if (input.assigneeId && (!assignee || assignee.status !== "ACTIVE")) throw new ApplicationError("Mitarbeiter nicht gefunden oder inaktiv.");
  return db.$transaction(async (tx) => {
    const u = await tx.application.update({ where: { id: a.id }, data: { assigneeId: input.assigneeId, ...(a.status === "NEW" && input.assigneeId ? { status: "IN_REVIEW" } : {}) } });
    await tx.applicationReview.create({
      data: {
        applicationId: a.id, authorId: input.actor.id ?? null, authorName: input.actor.label, type: "ASSIGNMENT", source: input.source,
        content: assignee ? `Zugewiesen an ${displayName(assignee)}` : "Zuweisung entfernt",
        ...(a.status === "NEW" && input.assigneeId ? { fromStatus: "NEW" as const, toStatus: "IN_REVIEW" as const } : {}),
      },
    });
    await recordEvent(
      {
        type: "application_assigned", category: "applications", module: "Bewerbungen", actor: input.actor, source: input.source, report: false,
        summary: `${applicationNo(a.number)} zugewiesen an ${assignee ? displayName(assignee) : "niemand"}`,
        audit: { action: "assign", entityType: "Application", entityId: a.id, targetUserId: input.assigneeId, oldValue: { assigneeId: a.assigneeId }, newValue: { assigneeId: input.assigneeId } },
      },
      tx,
    );
    if (input.assigneeId && input.assigneeId !== input.actor.id) {
      await notifyUsers([input.assigneeId], { type: "application", title: `Dir wurde ${applicationNo(a.number)} zugewiesen`, link: `/applications/${a.number}` }, tx);
    }
    return u;
  });
}

/** Entfernt alle Anhänge einer Bewerbung (Datenbank + Dateien). */
export async function deleteApplicationFiles(applicationId: string) {
  const atts = await db.attachment.findMany({ where: { applicationId }, select: { id: true, storagePath: true } });
  if (!atts.length) return 0;
  await db.attachment.deleteMany({ where: { id: { in: atts.map((a) => a.id) } } });
  await Promise.all(atts.map((a) => deleteStoredFile(a.storagePath)));
  return atts.length;
}

/** DSGVO: Antworten und Anhänge entfernen, Name/Discord-Daten pseudonymisieren, Status und Statistik bleiben erhalten. */
export async function anonymizeApplication(applicationId: string, actor: Actor) {
  const a = await db.application.findUnique({ where: { id: applicationId } });
  if (!a || a.anonymizedAt) return;
  await deleteApplicationFiles(applicationId);
  await db.$transaction(async (tx) => {
    await tx.applicationAnswer.deleteMany({ where: { applicationId } });
    await tx.applicationReview.updateMany({ where: { applicationId, type: { in: ["NOTE", "MESSAGE"] } }, data: { content: "[anonymisiert]" } });
    await tx.application.update({
      where: { id: applicationId },
      data: { applicantName: `Anonym ${applicationNo(a.number)}`, applicantDiscordId: null, applicantDiscordTag: null, decision: null, anonymizedAt: new Date() },
    });
    await recordEvent(
      { type: "application_anonymized", category: "applications", module: "Bewerbungen", actor, source: actor.id ? "WEB" : "SYSTEM", report: false, summary: `${applicationNo(a.number)} anonymisiert (Datenschutz)`, audit: { action: "anonymize", entityType: "Application", entityId: applicationId } },
      tx,
    );
  });
}
