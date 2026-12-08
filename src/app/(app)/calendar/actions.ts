"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf, hasPerm, type CurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord, notifyUsers } from "@/lib/server/notify";
import { LABELS, fmtDateTime } from "@/lib/format";

const eventSchema = z
  .object({
    id: z.string().optional(),
    title: z.string().trim().min(2, "Titel zu kurz").max(160),
    description: z.string().trim().max(5000).optional(),
    location: z.string().trim().max(200).optional(),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    allDay: z.boolean().default(false),
    category: z.enum(["MEETING", "TEAM_EVENT", "INTERVIEW", "INTERNAL", "OTHER"]),
    visibility: z.enum(["PRIVATE", "TEAM"]),
    status: z.enum(["PLANNED", "CONFIRMED", "CANCELLED", "DONE"]).default("PLANNED"),
    recurrence: z.enum(["NONE", "DAILY", "WEEKLY", "MONTHLY"]).default("NONE"),
    recurrenceInterval: z.coerce.number().int().min(1).max(52).default(1),
    recurrenceUntil: z.coerce.date().optional(),
    reminderMinutes: z.coerce.number().int().min(0).max(10080).optional(),
    notifyDiscord: z.boolean().default(false),
    participantIds: z.array(z.string()).max(100).default([]),
    applicationId: z.string().optional(),
  })
  .refine((v) => v.endAt > v.startAt, { message: "Das Ende muss nach dem Beginn liegen.", path: ["endAt"] });

async function loadEditable(id: string, user: CurrentUser) {
  const ev = await db.calendarEvent.findUnique({ where: { id }, include: { participants: true } });
  if (!ev) throw new ActionError("Termin nicht gefunden.");
  if (ev.creatorId !== user.id && !hasPerm(user, "calendar.edit")) throw new ActionError("Du kannst nur eigene Termine bearbeiten.");
  return ev;
}

export const saveEvent = secureAction("calendar.create", eventSchema, async (input, user) => {
  const existing = input.id ? await loadEditable(input.id, user) : null;
  const participantIds = [...new Set(input.participantIds)];
  const data = {
    title: input.title, description: input.description ?? null, location: input.location ?? null, startAt: input.startAt, endAt: input.endAt,
    allDay: input.allDay, category: input.category, visibility: input.visibility, status: input.status, recurrence: input.recurrence,
    recurrenceInterval: input.recurrenceInterval, recurrenceUntil: input.recurrence === "NONE" ? null : (input.recurrenceUntil ?? null),
    reminderMinutes: input.reminderMinutes ?? null, notifyDiscord: input.notifyDiscord, applicationId: input.applicationId ?? existing?.applicationId ?? null,
  };
  // Zeitänderung → Erinnerung erneut ermöglichen
  const timeChanged = existing && (existing.startAt.getTime() !== input.startAt.getTime() || existing.reminderMinutes !== data.reminderMinutes);

  const ev = await db.$transaction(async (tx) => {
    const saved = existing
      ? await tx.calendarEvent.update({ where: { id: existing.id }, data: { ...data, ...(timeChanged ? { lastReminderFor: null } : {}) } })
      : await tx.calendarEvent.create({ data: { ...data, creatorId: user.id } });

    const before = new Set(existing?.participants.map((p) => p.userId) ?? []);
    const toAdd = participantIds.filter((id) => !before.has(id));
    const toRemove = [...before].filter((id) => !participantIds.includes(id));
    if (toRemove.length) await tx.eventParticipant.deleteMany({ where: { eventId: saved.id, userId: { in: toRemove } } });
    if (toAdd.length) await tx.eventParticipant.createMany({ data: toAdd.map((userId) => ({ eventId: saved.id, userId, status: userId === user.id ? "ACCEPTED" : "PENDING" })) });

    await recordEvent(
      {
        type: existing ? "event_updated" : "event_created", category: "calendar", module: "Kalender", actor: actorOf(user), source: "WEB",
        summary: `${existing ? "Termin geändert" : "Termin erstellt"}: ${saved.title} (${fmtDateTime(saved.startAt)})`,
        fields: [
          { name: "Termin", value: saved.title }, { name: "Beginn", value: fmtDateTime(saved.startAt) }, { name: "Kategorie", value: LABELS.eventCategory[saved.category] },
          ...(saved.recurrence !== "NONE" ? [{ name: "Wiederholung", value: LABELS.recurrence[saved.recurrence] }] : []),
        ],
        report: saved.visibility === "TEAM",
        audit: {
          action: existing ? "update" : "create", entityType: "CalendarEvent", entityId: saved.id,
          oldValue: existing ? { title: existing.title, startAt: existing.startAt, endAt: existing.endAt, status: existing.status } : undefined,
          newValue: { title: saved.title, startAt: saved.startAt, endAt: saved.endAt, status: saved.status, participants: participantIds.length },
        },
      },
      tx,
    );
    await notifyUsers(
      (existing ? participantIds : toAdd).filter((id) => id !== user.id),
      { type: "event", title: existing ? `Termin geändert: ${saved.title}` : `Einladung: ${saved.title}`, body: fmtDateTime(saved.startAt), link: `/calendar?date=${saved.startAt.toISOString().slice(0, 10)}&event=${saved.id}` },
      tx,
    );
    return saved;
  });

  if (ev.notifyDiscord && ev.visibility === "TEAM") {
    await enqueueDiscord("event.notify", { eventId: ev.id, kind: existing ? "updated" : "created" }, `event:${ev.id}:${ev.updatedAt.getTime()}`);
  }
  revalidatePath("/calendar");
  return { ok: true, data: { id: ev.id }, message: existing ? "Termin aktualisiert." : "Termin erstellt." };
});

export const moveEvent = secureAction("calendar.create", z.object({ id: z.string(), deltaMs: z.number().int() }), async ({ id, deltaMs }, user) => {
  const ev = await loadEditable(id, user);
  if (deltaMs === 0) return { ok: true };
  const startAt = new Date(ev.startAt.getTime() + deltaMs);
  const endAt = new Date(ev.endAt.getTime() + deltaMs);
  await db.$transaction(async (tx) => {
    await tx.calendarEvent.update({ where: { id }, data: { startAt, endAt, lastReminderFor: null } });
    await recordEvent(
      {
        type: "event_moved", category: "calendar", module: "Kalender", actor: actorOf(user), source: "WEB",
        summary: `Termin verschoben: ${ev.title} → ${fmtDateTime(startAt)}`, fields: [{ name: "Termin", value: ev.title }, { name: "Neuer Beginn", value: fmtDateTime(startAt) }],
        report: ev.visibility === "TEAM",
        audit: { action: "move", entityType: "CalendarEvent", entityId: id, oldValue: { startAt: ev.startAt }, newValue: { startAt } },
      },
      tx,
    );
    await notifyUsers(ev.participants.map((p) => p.userId).filter((u) => u !== user.id), { type: "event", title: `Termin verschoben: ${ev.title}`, body: fmtDateTime(startAt), link: `/calendar?date=${startAt.toISOString().slice(0, 10)}&event=${id}` }, tx);
  });
  if (ev.notifyDiscord && ev.visibility === "TEAM") await enqueueDiscord("event.notify", { eventId: id, kind: "updated" }, `event:${id}:${startAt.getTime()}`);
  revalidatePath("/calendar");
  return { ok: true, message: "Termin verschoben." };
});

export const deleteEvent = secureAction("calendar.create", z.object({ id: z.string() }), async ({ id }, user) => {
  const ev = await loadEditable(id, user);
  await db.$transaction(async (tx) => {
    await tx.calendarEvent.delete({ where: { id } });
    await recordEvent(
      {
        type: "event_deleted", category: "calendar", module: "Kalender", actor: actorOf(user), source: "WEB", severity: "WARNING",
        summary: `Termin gelöscht: ${ev.title} (${fmtDateTime(ev.startAt)})`, fields: [{ name: "Termin", value: ev.title }], report: ev.visibility === "TEAM",
        audit: { action: "delete", entityType: "CalendarEvent", entityId: id, oldValue: { title: ev.title, startAt: ev.startAt } },
      },
      tx,
    );
    await notifyUsers(ev.participants.map((p) => p.userId).filter((u) => u !== user.id), { type: "event", title: `Termin abgesagt: ${ev.title}`, body: fmtDateTime(ev.startAt) }, tx);
  });
  if (ev.notifyDiscord && ev.visibility === "TEAM") await enqueueDiscord("event.notify", { kind: "deleted", title: ev.title, startAt: ev.startAt.toISOString() }, `event:${id}:deleted`);
  revalidatePath("/calendar");
  return { ok: true, message: "Termin gelöscht." };
});

export const respondEvent = secureAction(
  "calendar.view",
  z.object({ eventId: z.string(), status: z.enum(["ACCEPTED", "DECLINED", "TENTATIVE"]) }),
  async ({ eventId, status }, user) => {
    const p = await db.eventParticipant.findUnique({ where: { eventId_userId: { eventId, userId: user.id } }, include: { event: true } });
    if (!p) throw new ActionError("Du bist nicht zu diesem Termin eingeladen.");
    await db.eventParticipant.update({ where: { eventId_userId: { eventId, userId: user.id } }, data: { status, respondedAt: new Date() } });
    if (p.event.creatorId && p.event.creatorId !== user.id) {
      await notifyUsers([p.event.creatorId], { type: "event", title: `${user.displayName}: ${LABELS.participantStatus[status]} – ${p.event.title}`, link: `/calendar?event=${eventId}` });
    }
    revalidatePath("/calendar");
    return { ok: true, message: `Antwort: ${LABELS.participantStatus[status]}` };
  },
);
