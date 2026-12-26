import type { Metadata } from "next";
import { t as tt } from "@/lib/i18n";
import { addDays, endOfMonth, endOfWeek, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { eventsInRange } from "@/lib/server/queries";
import { displayName } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { CalendarView, type CalEvent, type CalFilter, type ViewMode } from "./calendar-client";

export const metadata: Metadata = { get title() { return tt("Kalender"); } };

export default async function CalendarPage({ searchParams }: PageArgs) {
  const user = await requirePermission("calendar.view");
  const params = await searchParams;
  const view = (["month", "week", "day", "list"].includes(sp(params, "view") ?? "") ? sp(params, "view") : "month") as ViewMode;
  const dateParam = sp(params, "date");
  const anchor = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? new Date(`${dateParam}T12:00:00`) : new Date();

  let from: Date, to: Date;
  if (view === "month") {
    from = startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 });
    to = addDays(endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 }), 1);
  } else if (view === "week") {
    from = startOfWeek(anchor, { weekStartsOn: 1 });
    to = addDays(from, 7);
  } else if (view === "day") {
    from = startOfDay(anchor);
    to = addDays(from, 1);
  } else {
    from = startOfDay(anchor);
    to = addDays(from, 60);
  }

  const canEditAll = hasPerm(user, "calendar.edit");
  const canTickets = hasPerm(user, "tickets.view");
  // Kalender-Auswahl: alle, nur persönliche oder nur geteilte Termine
  const cal = (["mine", "team"].includes(sp(params, "cal") ?? "") ? sp(params, "cal") : "all") as CalFilter;
  const newFor = sp(params, "newFor") ?? null;
  const [allOccurrences, absences, users, tickets] = await Promise.all([
    eventsInRange(user.id, from, to),
    db.absence.findMany({
      where: { status: "APPROVED", startDate: { lt: to }, endDate: { gte: from } },
      include: { user: { select: { username: true, firstName: true, lastName: true } } },
    }),
    db.user.findMany({ where: { status: "ACTIVE", member: { isNot: null } }, select: { id: true, username: true, firstName: true, lastName: true }, orderBy: { username: "asc" } }),
    canTickets
      ? db.ticket.findMany({
          where: { OR: [{ status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } }, ...(newFor ? [{ id: newFor }] : [])] },
          orderBy: { number: "desc" }, take: 300, select: { id: true, number: true, subject: true },
        })
      : [],
  ]);
  const occurrences = allOccurrences.filter((o) => cal === "all" || (cal === "team" ? o.visibility === "TEAM" : o.visibility === "PRIVATE"));

  const events: CalEvent[] = occurrences.map((o) => ({
    key: o.occurrenceKey,
    id: o.id,
    title: o.title,
    description: o.description,
    location: o.location,
    start: o.occurrenceStart.toISOString(),
    end: o.occurrenceEnd.toISOString(),
    seriesStart: o.startAt.toISOString(),
    seriesEnd: o.endAt.toISOString(),
    allDay: o.allDay,
    category: o.category,
    visibility: o.visibility,
    status: o.status,
    recurrence: o.recurrence,
    recurrenceInterval: o.recurrenceInterval,
    recurrenceUntil: o.recurrenceUntil?.toISOString() ?? null,
    reminderMinutes: o.reminderMinutes,
    notifyDiscord: o.notifyDiscord,
    creator: o.creator ? { id: o.creator.id, name: displayName(o.creator) } : null,
    participants: o.participants.map((p) => ({ userId: p.userId, name: displayName(p.user), status: p.status })),
    myStatus: o.participants.find((p) => p.userId === user.id)?.status ?? null,
    canEdit: hasPerm(user, "calendar.create") && (o.creatorId === user.id || canEditAll),
    ticket: canTickets && o.ticket ? { id: o.ticket.id, number: o.ticket.number, subject: o.ticket.subject, rsvp: o.ticketRsvp ?? null } : null,
    kind: "event",
  }));
  for (const a of cal === "mine" ? [] : absences) {
    events.push({
      key: `absence:${a.id}`, id: a.id, title: `${displayName(a.user)} – ${a.type === "SICK" ? tt("Krank") : a.type === "VACATION" ? tt("Urlaub") : tt("Abwesend")}`,
      description: null, location: null, start: startOfDay(a.startDate).toISOString(), end: addDays(startOfDay(a.endDate), 1).toISOString(),
      seriesStart: a.startDate.toISOString(), seriesEnd: a.endDate.toISOString(), allDay: true, category: "OTHER", visibility: "TEAM", status: "CONFIRMED",
      recurrence: "NONE", recurrenceInterval: 1, recurrenceUntil: null, reminderMinutes: null, notifyDiscord: false, creator: null, participants: [],
      myStatus: null, canEdit: false, ticket: null, kind: "absence",
    });
  }

  return (
    <CalendarView
      view={view}
      anchor={anchor.toISOString()}
      events={events}
      users={users.map((u) => ({ id: u.id, name: displayName(u) }))}
      canCreate={hasPerm(user, "calendar.create")}
      selfId={user.id}
      openEventId={sp(params, "event") ?? null}
      cal={cal}
      tickets={tickets.map((t) => ({ id: t.id, label: `#${t.number} · ${t.subject}`.slice(0, 90) }))}
      newForTicket={newFor && tickets.some((t) => t.id === newFor) ? newFor : null}
    />
  );
}
