"use server";

import { z } from "zod";
import { t as tt } from "@/lib/i18n";
import { redirect } from "next/navigation";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { applicationNo, ticketNo } from "@/lib/format";
import { TicketError, createTicket } from "@/lib/services/tickets";
import { ApplicationError, addApplicationNote, anonymizeApplication, assignApplication, deleteApplicationFiles, setApplicationStatus } from "@/lib/services/applications";
import { requirementLines } from "@/lib/public-application";

async function wrap<T>(fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApplicationError) throw new ActionError(e.message);
    throw e;
  }
}

const STATUS = z.enum(["NEW", "IN_REVIEW", "INTERVIEW", "ACCEPTED", "REJECTED", "ON_HOLD"]);

export const setApplicationStatusAction = secureAction(
  ["applications.edit", "applications.decide"],
  z.object({ applicationId: z.string(), status: STATUS, message: z.string().trim().max(1000).optional() }),
  async (input, user) => {
    const final = input.status === "ACCEPTED" || input.status === "REJECTED";
    const current = await db.application.findUnique({ where: { id: input.applicationId }, select: { status: true } });
    const wasFinal = current?.status === "ACCEPTED" || current?.status === "REJECTED";
    if ((final || wasFinal) && !hasPerm(user, "applications.decide")) throw new ActionError(tt("Nur berechtigte Personen dürfen Bewerbungen annehmen oder ablehnen."));
    if (!final && !hasPerm(user, "applications.edit")) throw new ActionError(tt("Keine Berechtigung."));
    await wrap(() => setApplicationStatus({ ...input, actor: actorOf(user), source: "WEB" }));
    return { ok: true, message: tt("Status aktualisiert.") };
  },
);

export const addApplicationNoteAction = secureAction("applications.edit", z.object({ applicationId: z.string(), content: z.string().trim().min(1).max(4000) }), async (input, user) => {
  await addApplicationNote({ ...input, actor: actorOf(user), source: "WEB" });
  return { ok: true, message: tt("Notiz gespeichert.") };
});

export const assignApplicationAction = secureAction("applications.edit", z.object({ applicationId: z.string(), assigneeId: z.string().optional() }), async (input, user) => {
  await wrap(() => assignApplication({ applicationId: input.applicationId, assigneeId: input.assigneeId ?? null, actor: actorOf(user), source: "WEB" }));
  return { ok: true, message: tt("Zuweisung gespeichert.") };
});

export const anonymizeApplicationAction = secureAction("applications.decide", z.object({ applicationId: z.string() }), async ({ applicationId }, user) => {
  await anonymizeApplication(applicationId, actorOf(user));
  return { ok: true, message: tt("Bewerbung anonymisiert.") };
});

export const deleteApplication = secureAction("applications.decide", z.object({ applicationId: z.string(), confirm: z.enum(["LÖSCHEN", "DELETE"], { message: "Bitte LÖSCHEN eingeben" }) }), async ({ applicationId }, user) => {
  const a = await db.application.findUnique({ where: { id: applicationId }, include: { jobPosition: true } });
  if (!a) throw new ActionError(tt("Bewerbung nicht gefunden."));
  await deleteApplicationFiles(a.id);
  await db.$transaction(async (tx) => {
    await tx.application.delete({ where: { id: a.id } });
    await recordEvent(
      {
        type: "application_deleted", category: "applications", module: "Bewerbungen", actor: actorOf(user), source: "WEB", severity: "WARNING",
        summary: tt("Bewerbung {0} gelöscht", applicationNo(a.number)), fields: [{ name: tt("Bewerbung"), value: applicationNo(a.number) }, { name: "Position", value: a.jobPosition.name }],
        audit: { action: "delete", entityType: "Application", entityId: a.id, oldValue: { number: a.number, position: a.jobPosition.name, status: a.status } },
      },
      tx,
    );
  });
  if (a.discordMessageId && a.discordChannelId) await enqueueDiscord("application.delete_message", { channelId: a.discordChannelId, messageId: a.discordMessageId }, `app-del:${a.id}`);
  redirect("/applications");
});

// ───────────── Formular-Konfiguration ─────────────

const positionSchema = z.object({
  id: z.string().optional(),
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,32}$/, "Schlüssel: 2–32 Zeichen a–z, 0–9, -"),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional(),
  requirements: z.string().trim().max(5000).optional(),
  discordRoleId: z.string().trim().regex(/^\d{17,20}$/, "Ungültige Rollen-ID").optional(),
  active: z.coerce.boolean().default(false),
});

export const savePosition = secureAction("applications.configure", positionSchema, async (input, user) => {
  const dup = await db.applicationPosition.findFirst({ where: { key: input.key, ...(input.id ? { id: { not: input.id } } : {}) } });
  if (dup) throw new ActionError(tt("Dieser Schlüssel ist bereits vergeben."));
  const data = { key: input.key, name: input.name, description: input.description ?? null, requirements: requirementLines(input.requirements).join("\n") || null, discordRoleId: input.discordRoleId ?? null, active: input.active };
  await db.$transaction(async (tx) => {
    const p = input.id
      ? await tx.applicationPosition.update({ where: { id: input.id }, data })
      : await tx.applicationPosition.create({ data: { ...data, position: (await tx.applicationPosition.count()) * 10 } });
    await recordEvent(
      { type: input.id ? "position_updated" : "position_created", category: "applications", module: "Bewerbungen", actor: actorOf(user), source: "WEB", summary: tt("Bewerbungsposition „{0}“ {1}", p.name, input.id ? "bearbeitet" : "angelegt"), audit: { action: input.id ? "update" : "create", entityType: "ApplicationPosition", entityId: p.id, newValue: data } },
      tx,
    );
  });
  await refreshApplicationPanel();
  return { ok: true, message: tt("Position gespeichert.") };
});

export const deletePosition = secureAction("applications.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const p = await db.applicationPosition.findUnique({ where: { id }, include: { _count: { select: { applications: true } } } });
  if (!p) throw new ActionError(tt("Position nicht gefunden."));
  if (p._count.applications > 0) throw new ActionError(tt("Position hat Bewerbungen – bitte deaktivieren statt löschen."));
  await db.$transaction(async (tx) => {
    await tx.applicationPosition.delete({ where: { id } });
    await recordEvent({ type: "position_deleted", category: "applications", module: "Bewerbungen", actor: actorOf(user), source: "WEB", summary: tt("Bewerbungsposition „{0}“ gelöscht", p.name), audit: { action: "delete", entityType: "ApplicationPosition", entityId: id } }, tx);
  });
  await refreshApplicationPanel();
  return { ok: true, message: tt("Position gelöscht.") };
});

/** Liste offener Positionen im Discord-Panel auffrischen (der Bot tut nichts, wenn kein Panel steht). */
async function refreshApplicationPanel() {
  await enqueueDiscord("applications.panel", {}, `applications-panel:${Math.floor(Date.now() / 5000)}`);
}

const questionSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().min(3).max(45, "Discord erlaubt max. 45 Zeichen für Feldbeschriftungen"),
  placeholder: z.string().trim().max(100).optional(),
  type: z.enum(["SHORT_TEXT", "LONG_TEXT", "NUMBER", "SELECT"]),
  required: z.coerce.boolean().default(false),
  options: z.string().trim().max(500).optional(),
  minLength: z.coerce.number().int().min(0).max(4000).optional(),
  maxLength: z.coerce.number().int().min(1).max(4000).optional(),
  positionId: z.string().optional(),
  active: z.coerce.boolean().default(false),
});

export const saveQuestion = secureAction("applications.configure", questionSchema, async (input, user) => {
  const options = input.type === "SELECT" ? (input.options ?? "").split(",").map((o) => o.trim()).filter(Boolean).slice(0, 25) : [];
  if (input.type === "SELECT" && options.length < 2) throw new ActionError(tt("Auswahlfragen brauchen mindestens zwei Optionen (kommagetrennt)."));
  if (input.minLength && input.maxLength && input.minLength > input.maxLength) throw new ActionError(tt("Mindestlänge ist größer als Maximallänge."));
  const data = {
    label: input.label, placeholder: input.placeholder ?? null, type: input.type, required: input.required, options,
    minLength: input.minLength || null, maxLength: input.maxLength || null, positionId: input.positionId || null, active: input.active,
  };
  await db.$transaction(async (tx) => {
    const q = input.id
      ? await tx.applicationQuestion.update({ where: { id: input.id }, data })
      : await tx.applicationQuestion.create({ data: { ...data, sortOrder: ((await tx.applicationQuestion.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0) + 10 } });
    await recordEvent({ type: input.id ? "question_updated" : "question_created", category: "applications", module: "Bewerbungen", actor: actorOf(user), source: "WEB", report: false, summary: tt("Bewerbungsfrage „{0}“ {1}", q.label, input.id ? "bearbeitet" : tt("hinzugefügt")), audit: { action: input.id ? "update" : "create", entityType: "ApplicationQuestion", entityId: q.id, newValue: data } }, tx);
  });
  return { ok: true, message: tt("Frage gespeichert.") };
});

export const moveQuestion = secureAction("applications.configure", z.object({ id: z.string(), dir: z.enum(["up", "down"]) }), async ({ id, dir }) => {
  const all = await db.applicationQuestion.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  const i = all.findIndex((q) => q.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= all.length) return { ok: true };
  [all[i], all[j]] = [all[j]!, all[i]!];
  await db.$transaction(all.map((q, idx) => db.applicationQuestion.update({ where: { id: q.id }, data: { sortOrder: (idx + 1) * 10 } })));
  return { ok: true };
});

export const deleteQuestion = secureAction("applications.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const q = await db.applicationQuestion.findUnique({ where: { id } });
  if (!q) throw new ActionError(tt("Frage nicht gefunden."));
  await db.$transaction(async (tx) => {
    await tx.applicationQuestion.delete({ where: { id } });
    await recordEvent({ type: "question_deleted", category: "applications", module: "Bewerbungen", actor: actorOf(user), source: "WEB", report: false, summary: tt("Bewerbungsfrage „{0}“ gelöscht", q.label), audit: { action: "delete", entityType: "ApplicationQuestion", entityId: id } }, tx);
  });
  return { ok: true, message: tt("Frage gelöscht – bestehende Antworten bleiben erhalten.") };
});

export const scheduleInterview = secureAction(
  "applications.edit",
  z.object({
    applicationId: z.string(),
    startAt: z.coerce.date(),
    durationMin: z.coerce.number().int().min(10).max(240).default(30),
    location: z.string().trim().max(120).optional(),
    participantIds: z.array(z.string()).max(20).default([]),
  }),
  async (input, user) => {
    const a = await db.application.findUnique({ where: { id: input.applicationId }, include: { jobPosition: true } });
    if (!a) throw new ActionError(tt("Bewerbung nicht gefunden."));
    if (input.startAt.getTime() < Date.now() - 60_000) throw new ActionError(tt("Der Termin liegt in der Vergangenheit."));
    const participants = [...new Set([user.id, ...input.participantIds])];
    const ev = await db.$transaction(async (tx) => {
      const e = await tx.calendarEvent.create({
        data: {
          title: tt("Bewerbungsgespräch {0} – {1}", applicationNo(a.number), a.jobPosition.name), category: "INTERVIEW", visibility: "TEAM", startAt: input.startAt,
          endAt: new Date(input.startAt.getTime() + input.durationMin * 60_000), location: input.location ?? null, reminderMinutes: 30, notifyDiscord: false,
          creatorId: user.id, applicationId: a.id, participants: { create: participants.map((userId) => ({ userId, status: userId === user.id ? "ACCEPTED" : "PENDING" })) },
        },
      });
      await tx.applicationReview.create({ data: { applicationId: a.id, authorId: user.id, authorName: user.displayName, type: "NOTE", source: "WEB", content: tt("Gespräch geplant für {0}", input.startAt.toISOString()) } });
      await recordEvent(
        { type: "interview_scheduled", category: "applications", module: "Bewerbungen", actor: actorOf(user), source: "WEB", summary: tt("Bewerbungsgespräch für {0} geplant", applicationNo(a.number)), fields: [{ name: tt("Bewerbung"), value: applicationNo(a.number) }], audit: { action: "interview", entityType: "Application", entityId: a.id, newValue: { eventId: e.id } } },
        tx,
      );
      return e;
    });
    if (a.status !== "INTERVIEW" && a.status !== "ACCEPTED" && a.status !== "REJECTED") {
      await wrap(() => setApplicationStatus({ applicationId: a.id, status: "INTERVIEW", actor: actorOf(user), source: "WEB", message: null }));
    }
    return { ok: true, data: { eventId: ev.id }, message: tt("Gespräch im Kalender eingetragen.") };
  },
);

/** Ticket mit dem Bewerber öffnen – der Bot legt einen privaten Ticketkanal mit Bewerber und Team an. */
export const openApplicantTicket = secureAction("applications.edit", z.object({ applicationId: z.string() }), async ({ applicationId }, user) => {
  if (!hasPerm(user, "tickets.edit")) throw new ActionError(tt("Dafür brauchst du zusätzlich das Recht, Tickets zu erstellen."));
  const app = await db.application.findUnique({ where: { id: applicationId }, include: { jobPosition: { select: { name: true } } } });
  if (!app || app.anonymizedAt) throw new ActionError(tt("Bewerbung nicht gefunden."));
  if (!app.applicantDiscordId) throw new ActionError(tt("Zu dieser Bewerbung ist keine Discord-ID hinterlegt – ein Ticket ist nicht möglich."));
  const no = applicationNo(app.number);
  const existing = await db.ticket.findFirst({
    where: { creatorDiscordId: app.applicantDiscordId, subject: { startsWith: tt("Bewerbung {0}", no) }, status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } },
    select: { number: true },
  });
  if (existing) return { ok: true, data: { number: existing.number }, message: tt("Es gibt schon ein offenes Ticket zu dieser Bewerbung.") };

  const category =
    (await db.ticketCategory.findFirst({ where: { key: "application", active: true } })) ??
    (await db.ticketCategory.findFirst({ where: { key: "general", active: true } })) ??
    (await db.ticketCategory.findFirst({ where: { active: true }, orderBy: { position: "asc" } }));
  if (!category) throw new ActionError(tt("Es gibt keine aktive Ticketkategorie."));

  const t = await createTicket({
    categoryId: category.id,
    subject: tt("Bewerbung {0} – {1}", no, app.jobPosition.name),
    description: tt("Hallo {0}, wir haben ein paar Fragen zu deiner Bewerbung {1} als {2}. Bitte antworte hier im Ticket.", app.applicantName, no, app.jobPosition.name),
    creatorDiscordId: app.applicantDiscordId, creatorName: app.applicantName, source: "WEB", actor: actorOf(user),
  }).catch((e) => { if (e instanceof TicketError) throw new ActionError(e.message); throw e; });
  await addApplicationNote({ applicationId, content: tt("Ticket {0} mit dem Bewerber geöffnet.", ticketNo(t.number)), actor: actorOf(user), source: "WEB" });
  return { ok: true, data: { number: t.number }, message: tt("Ticket {0} geöffnet – der Bot legt den Kanal an.", ticketNo(t.number)) };
});
