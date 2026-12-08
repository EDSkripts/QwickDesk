import { addDays, addMonths, addWeeks } from "date-fns";

export type RecurringLike = {
  id: string;
  startAt: Date;
  endAt: Date;
  recurrence: "NONE" | "DAILY" | "WEEKLY" | "MONTHLY";
  recurrenceInterval: number;
  recurrenceUntil: Date | null;
};

export type Occurrence<T> = T & { occurrenceStart: Date; occurrenceEnd: Date; occurrenceKey: string };

function step(date: Date, rec: RecurringLike["recurrence"], n: number) {
  if (rec === "DAILY") return addDays(date, n);
  if (rec === "WEEKLY") return addWeeks(date, n);
  return addMonths(date, n);
}

/**
 * Expandiert (wiederkehrende) Termine in konkrete Vorkommen innerhalb [from, to).
 * Begrenzung auf 1000 Iterationen pro Serie als Schutz vor Endlosschleifen.
 */
export function expandOccurrences<T extends RecurringLike>(events: T[], from: Date, to: Date): Occurrence<T>[] {
  const out: Occurrence<T>[] = [];
  for (const ev of events) {
    const duration = ev.endAt.getTime() - ev.startAt.getTime();
    if (ev.recurrence === "NONE") {
      if (ev.startAt < to && ev.endAt > from) {
        out.push({ ...ev, occurrenceStart: ev.startAt, occurrenceEnd: ev.endAt, occurrenceKey: `${ev.id}:${ev.startAt.toISOString()}` });
      }
      continue;
    }
    const interval = Math.max(1, ev.recurrenceInterval);
    const until = ev.recurrenceUntil && ev.recurrenceUntil < to ? ev.recurrenceUntil : to;
    // Schnellvorlauf für tägliche/wöchentliche Serien
    let i = 0;
    if (ev.recurrence !== "MONTHLY" && ev.startAt < from) {
      const unitMs = (ev.recurrence === "DAILY" ? 1 : 7) * 86_400_000 * interval;
      i = Math.max(0, Math.floor((from.getTime() - duration - ev.startAt.getTime()) / unitMs));
    }
    for (let guard = 0; guard < 1000; guard++, i++) {
      const start = step(ev.startAt, ev.recurrence, i * interval);
      if (start >= until && start >= to) break;
      if (start > until) break;
      const end = new Date(start.getTime() + duration);
      if (start < to && end > from) {
        out.push({ ...ev, occurrenceStart: start, occurrenceEnd: end, occurrenceKey: `${ev.id}:${start.toISOString()}` });
      }
      if (start >= to) break;
    }
  }
  return out.sort((a, b) => a.occurrenceStart.getTime() - b.occurrenceStart.getTime());
}
