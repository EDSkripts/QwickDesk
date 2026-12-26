import { addDays, startOfDay } from "date-fns";
import { t } from "@/lib/i18n";
import type { Prisma } from "@/generated/prisma/client";
import { expandOccurrences } from "@/lib/recurrence";
import { db } from "./db";

/** Termine, die ein Benutzer sehen darf: Team-Termine + eigene/zugewiesene private Termine. */
export function visibleEventsWhere(userId: string): Prisma.CalendarEventWhereInput {
  return {
    OR: [{ visibility: "TEAM" }, { creatorId: userId }, { participants: { some: { userId } } }],
  };
}

export async function eventsInRange(userId: string, from: Date, to: Date) {
  const events = await db.calendarEvent.findMany({
    where: {
      AND: [
        visibleEventsWhere(userId),
        {
          OR: [
            { recurrence: "NONE", startAt: { lt: to }, endAt: { gt: from } },
            { recurrence: { not: "NONE" }, startAt: { lt: to }, OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: from } }] },
          ],
        },
      ],
    },
    include: {
      creator: { select: { id: true, username: true, firstName: true, lastName: true } },
      ticket: { select: { id: true, number: true, subject: true } },
      participants: { include: { user: { select: { id: true, username: true, firstName: true, lastName: true, avatarPath: true } } } },
    },
  });
  return expandOccurrences(events, from, to);
}

/** Aktuell (heute) genehmigte Abwesenheiten */
export async function absentToday() {
  const today = startOfDay(new Date());
  return db.absence.findMany({
    where: { status: "APPROVED", startDate: { lt: addDays(today, 1) }, endDate: { gte: today } },
    include: { user: { select: { id: true, username: true, firstName: true, lastName: true, avatarPath: true } } },
  });
}

/** Zählt Datensätze pro Tag der letzten n Tage (für Diagramme). */
export async function dailyCounts(table: "Ticket" | "Application" | "Task" | "SystemEvent" | "Review", dateColumn: string, days: number) {
  const since = startOfDay(addDays(new Date(), -(days - 1)));
  const allowedCols = new Set(["createdAt", "submittedAt", "closedAt", "completedAt"]);
  if (!allowedCols.has(dateColumn)) throw new Error(t("Ungültige Spalte"));
  // Tageszuordnung (Europe/Berlin) hier statt in SQL: MariaDB-Hoster haben oft keine Zeitzonentabellen.
  const rows = await db.$queryRawUnsafe<{ d: Date }[]>(`SELECT \`${dateColumn}\` AS d FROM \`${table}\` WHERE \`${dateColumn}\` >= ?`, since);
  const berlinDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
  const map = new Map<string, number>();
  for (const r of rows) {
    const k = berlinDay.format(new Date(r.d));
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return Array.from({ length: days }, (_, i) => {
    const d = addDays(since, i);
    return { date: d, count: map.get(berlinDay.format(new Date(d.getTime() + 12 * 3_600_000))) ?? 0 };
  });
}
