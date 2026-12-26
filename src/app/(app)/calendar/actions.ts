"use server";

import { revalidatePath } from "next/cache";
import { t as tt } from "@/lib/i18n";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf, hasPerm, type CurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord, notifyUsers } from "@/lib/server/notify";
import { LABELS, fmtDateTime } from "@/lib/format";
import { parseQuickEvent } from "@/lib/quick-event";
import { format } from "date-fns";
import { dfLocale, pat } from "@/lib/format";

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
    /** Verknüpftes Ticket; "" = Verknüpfung entfernen */
    ticketId: z.string().max(40).optional(),
  })
  .refine((v) => v.endAt > v.startAt, { message: "Das Ende muss nach dem Beginn liegen.", path: ["endAt"] });

/** Prüft ein zu verknüpfendes Ticket. Ohne Ticket-Rechte bleibt die bisherige Verknüpfung unverändert. */
async function resolveTicket(ticketId: string | undefined, user: CurrentUser, current: string | null): Promise<string | null> {
  if (ticketId === undefined || !hasPerm(user, "tickets.view")) return current;
  if (!ticketId) return null;
  const t = await db.ticket.findUnique({ where: { id: ticketId }, select: { id: true } });
  if (!t) throw new ActionError(tt("Ticket nicht gefunden."));
  return t.id;
}

async function loadEditable(id: string, user: CurrentUser) {
  const ev = await db.calendarEvent.findUnique({ where: { id }, include: { participants: true } });
  if (!ev) throw new ActionError(tt("Termin nicht gefunden."));
  if (ev.creatorId !== user.id && !hasPerm(user, "calendar.edit")) throw new ActionError(tt("Du kannst nur eigene Termine bearbeiten."));
  return ev;
}

/** Terminanfrage im Ticketkanal: Ersteller wird gepingt und kann annehmen, ablehnen oder „vielleicht“ drücken */
async function requestTicketRsvp(eventId: string, ticketId: string | null) {
  if (!ticketId) return;
  const t = await db.ticket.findUnique({ where: { id: ticketId }, select: { discordChannelId: true, creatorDiscordId: true, status: true } });
  if (!t?.discordChannelId || !t.creatorDiscordId || t.status === "CLOSED" || t.status === "ARCHIVED") return;
  await db.calendarEvent.update({ where: { id: eventId }, data: { ticketRsvp: "PENDING", ticketRsvpAt: null } });
  await enqueueDiscord("ticket.event_request", { eventId }, `ticket-rsvp:${eventId}:${Date.now()}`);
}

export const saveEvent = secureAction("calendar.create", eventSchema, async (input, user) => {
  const existing = input.id ? await loadEditable(input.id, user) : null;
  const participantIds = [...new Set(input.participantIds)];
  const ticketId = await resolveTicket(input.ticketId, user, existing?.ticketId ?? null);
  const data = {
    title: input.title, description: input.description ?? null, location: input.location ?? null, startAt: input.startAt, endAt: input.endAt,
    allDay: input.allDay, category: input.category,
    // Ticket-Termine sind immer geteilt (Team + Ping im Ticketkanal)
    visibility: ticketId ? ("TEAM" as const) : input.visibility, status: input.status, recurrence: input.recurrence,
    recurrenceInterval: input.recurrenceInterval, recurrenceUntil: input.recurrence === "NONE" ? null : (input.recurrenceUntil ?? null),
    reminderMinutes: input.reminderMinutes ?? null, notifyDiscord: input.notifyDiscord, applicationId: input.applicationId ?? existing?.applicationId ?? null,
    ticketId,
  };
  // Zeitänderung → Erinnerung erneut ermöglichen
  const timeChanged = existing && (existing.startAt.getTime() !== input.startAt.getTime() || existing.reminderMinutes !== data.reminderMinutes);
  // Verschoben oder anderes Ticket → Termin-Ping im Ticket erneut ermöglichen
  const pingReset = !existing || existing.startAt.getTime() !== input.startAt.getTime() || existing.ticketId !== ticketId;

  const ev = await db.$transaction(async (tx) => {
    const saved = existing
      ? await tx.calendarEvent.update({ where: { id: existing.id }, data: { ...data, ...(timeChanged ? { lastReminderFor: null } : {}), ...(pingReset ? { ticketPingFor: null } : {}) } })
      : await tx.calendarEvent.create({ data: { ...data, creatorId: user.id } });

    const before = new Set(existing?.participants.map((p) => p.userId) ?? []);
    const toAdd = participantIds.filter((id) => !before.has(id));
    const toRemove = [...before].filter((id) => !participantIds.includes(id));
    if (toRemove.length) await tx.eventParticipant.deleteMany({ where: { eventId: saved.id, userId: { in: toRemove } } });
    if (toAdd.length) await tx.eventParticipant.createMany({ data: toAdd.map((userId) => ({ eventId: saved.id, userId, status: userId === user.id ? "ACCEPTED" : "PENDING" })) });

    await recordEvent(
      {
        type: existing ? "event_updated" : "event_created", category: "calendar", module: "Kalender", actor: actorOf(user), source: "WEB",
        summary: `${existing ? tt("Termin geändert") : tt("Termin erstellt")}: ${saved.title} (${fmtDateTime(saved.startAt)})`,
        fields: [
          { name: tt("Termin"), value: saved.title }, { name: tt("Beginn"), value: fmtDateTime(saved.startAt) }, { name: tt("Kategorie"), value: LABELS.eventCategory[saved.category] },
          ...(saved.recurrence !== "NONE" ? [{ name: tt("Wiederholung"), value: LABELS.recurrence[saved.recurrence] }] : []),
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
      { type: "event", title: existing ? tt("Termin geändert: {0}", saved.title) : tt("Einladung: {0}", saved.title), body: fmtDateTime(saved.startAt), link: `/calendar?date=${saved.startAt.toISOString().slice(0, 10)}&event=${saved.id}` },
      tx,
    );
    return saved;
  });

  if (ev.notifyDiscord && ev.visibility === "TEAM") {
    await enqueueDiscord("event.notify", { eventId: ev.id, kind: existing ? "updated" : "created" }, `event:${ev.id}:${ev.updatedAt.getTime()}`);
  }
  if (pingReset && ev.ticketId) await requestTicketRsvp(ev.id, ev.ticketId);
  revalidatePath("/calendar");
  return { ok: true, data: { id: ev.id }, message: existing ? tt("Termin aktualisiert.") : tt("Termin erstellt.") };
});

const DAY = 86_400_000;
export const moveEvent = secureAction(
  "calendar.create",
  // deltaMs verschiebt den Termin, endDeltaMs ändert nur das Ende (Dauer ziehen)
  z.object({ id: z.string(), deltaMs: z.number().int().min(-366 * DAY).max(366 * DAY), endDeltaMs: z.number().int().min(-366 * DAY).max(366 * DAY).optional() }),
  async ({ id, deltaMs, endDeltaMs }, user) => {
  const ev = await loadEditable(id, user);
  if (deltaMs === 0 && !endDeltaMs) return { ok: true };
  const startAt = new Date(ev.startAt.getTime() + deltaMs);
  const endAt = new Date(ev.endAt.getTime() + deltaMs + (endDeltaMs ?? 0));
  if (endAt.getTime() - startAt.getTime() < 15 * 60_000) throw new ActionError(tt("Ein Termin dauert mindestens 15 Minuten."));
  await db.$transaction(async (tx) => {
    await tx.calendarEvent.update({ where: { id }, data: { startAt, endAt, lastReminderFor: null, ...(startAt.getTime() !== ev.startAt.getTime() ? { ticketPingFor: null } : {}) } });
    const label = endDeltaMs && !deltaMs ? tt("Termindauer geändert") : tt("Termin verschoben");
    await recordEvent(
      {
        type: "event_moved", category: "calendar", module: "Kalender", actor: actorOf(user), source: "WEB",
        summary: `${label}: ${ev.title} → ${fmtDateTime(startAt)}`, fields: [{ name: tt("Termin"), value: ev.title }, { name: tt("Neuer Beginn"), value: fmtDateTime(startAt) }],
        report: ev.visibility === "TEAM",
        audit: { action: "move", entityType: "CalendarEvent", entityId: id, oldValue: { startAt: ev.startAt, endAt: ev.endAt }, newValue: { startAt, endAt } },
      },
      tx,
    );
    await notifyUsers(ev.participants.map((p) => p.userId).filter((u) => u !== user.id), { type: "event", title: tt("Termin verschoben: {0}", ev.title), body: fmtDateTime(startAt), link: `/calendar?date=${startAt.toISOString().slice(0, 10)}&event=${id}` }, tx);
  });
  if (ev.notifyDiscord && ev.visibility === "TEAM") await enqueueDiscord("event.notify", { eventId: id, kind: "updated" }, `event:${id}:${startAt.getTime()}`);
  if (ev.ticketId && startAt.getTime() !== ev.startAt.getTime()) await requestTicketRsvp(id, ev.ticketId);
  revalidatePath("/calendar");
  return { ok: true, message: endDeltaMs && !deltaMs ? tt("Dauer geändert.") : tt("Termin verschoben.") };
  },
);

/** Schnelleingabe („Meeting morgen 15 Uhr #12“) → persönlicher Termin */
export const quickAddEvent = secureAction(
  "calendar.create",
  z.object({ text: z.string().trim().min(2, "Bitte etwas eingeben.").max(300), shared: z.boolean().default(false) }),
  async ({ text, shared }, user) => {
    const q = parseQuickEvent(text);
    if (!q) throw new ActionError(tt("Das konnte ich nicht lesen. Beispiel: „Meeting morgen 15 Uhr“."));
    let ticketId: string | null = null;
    if (q.ticketNumber !== null && hasPerm(user, "tickets.view")) {
      const t = await db.ticket.findUnique({ where: { number: q.ticketNumber }, select: { id: true } });
      if (!t) throw new ActionError(tt("Ticket #{0} gibt es nicht.", q.ticketNumber));
      ticketId = t.id;
    }
    const ev = await db.$transaction(async (tx) => {
      const saved = await tx.calendarEvent.create({
        data: {
          title: q.title, startAt: q.start, endAt: q.end, allDay: q.allDay, category: "OTHER", visibility: shared || ticketId ? "TEAM" : "PRIVATE",
          status: "PLANNED", notifyDiscord: false, reminderMinutes: q.allDay ? null : 30, creatorId: user.id, ticketId,
          participants: { create: { userId: user.id, status: "ACCEPTED", respondedAt: new Date() } },
        },
      });
      await recordEvent(
        {
          type: "event_created", category: "calendar", module: "Kalender", actor: actorOf(user), source: "WEB",
          summary: tt("Termin erstellt: {0} ({1})", saved.title, fmtDateTime(saved.startAt)), fields: [{ name: tt("Termin"), value: saved.title }, { name: tt("Beginn"), value: fmtDateTime(saved.startAt) }],
          report: shared,
          audit: { action: "create", entityType: "CalendarEvent", entityId: saved.id, newValue: { title: saved.title, startAt: saved.startAt, endAt: saved.endAt, quick: true } },
        },
        tx,
      );
      return saved;
    });
    if (ticketId) await requestTicketRsvp(ev.id, ticketId);
    revalidatePath("/calendar");
    revalidatePath("/dashboard");
    const when = q.allDay ? format(q.start, pat("EEEE, d. MMMM"), { locale: dfLocale() }) : format(q.start, pat("EEEE, d. MMMM · HH:mm"), { locale: dfLocale() }) + tt(" Uhr");
    return { ok: true, data: { id: ev.id, date: format(q.start, "yyyy-MM-dd") }, message: tt("„{0}“ eingetragen: {1}", q.title, when) };
  },
);

export const deleteEvent = secureAction("calendar.create", z.object({ id: z.string() }), async ({ id }, user) => {
  const ev = await loadEditable(id, user);
  await db.$transaction(async (tx) => {
    await tx.calendarEvent.delete({ where: { id } });
    await recordEvent(
      {
        type: "event_deleted", category: "calendar", module: "Kalender", actor: actorOf(user), source: "WEB", severity: "WARNING",
        summary: tt("Termin gelöscht: {0} ({1})", ev.title, fmtDateTime(ev.startAt)), fields: [{ name: tt("Termin"), value: ev.title }], report: ev.visibility === "TEAM",
        audit: { action: "delete", entityType: "CalendarEvent", entityId: id, oldValue: { title: ev.title, startAt: ev.startAt } },
      },
      tx,
    );
    await notifyUsers(ev.participants.map((p) => p.userId).filter((u) => u !== user.id), { type: "event", title: tt("Termin abgesagt: {0}", ev.title), body: fmtDateTime(ev.startAt) }, tx);
  });
  if (ev.notifyDiscord && ev.visibility === "TEAM") await enqueueDiscord("event.notify", { kind: "deleted", title: ev.title, startAt: ev.startAt.toISOString() }, `event:${id}:deleted`);
  revalidatePath("/calendar");
  return { ok: true, message: tt("Termin gelöscht.") };
});

export const respondEvent = secureAction(
  "calendar.view",
  z.object({ eventId: z.string(), status: z.enum(["ACCEPTED", "DECLINED", "TENTATIVE"]) }),
  async ({ eventId, status }, user) => {
    const p = await db.eventParticipant.findUnique({ where: { eventId_userId: { eventId, userId: user.id } }, include: { event: true } });
    if (!p) throw new ActionError(tt("Du bist nicht zu diesem Termin eingeladen."));
    await db.eventParticipant.update({ where: { eventId_userId: { eventId, userId: user.id } }, data: { status, respondedAt: new Date() } });
    if (p.event.creatorId && p.event.creatorId !== user.id) {
      await notifyUsers([p.event.creatorId], { type: "event", title: `${user.displayName}: ${LABELS.participantStatus[status]} – ${p.event.title}`, link: `/calendar?event=${eventId}` });
    }
    revalidatePath("/calendar");
    return { ok: true, message: tt("Antwort: {0}", LABELS.participantStatus[status]) };
  },
);
