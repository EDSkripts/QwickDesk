import { describe, expect, it } from "vitest";
import { expandOccurrences } from "@/lib/recurrence";

const base = { id: "e1", recurrenceInterval: 1, recurrenceUntil: null as Date | null };
const d = (s: string) => new Date(s);

describe("expandOccurrences", () => {
  it("liefert Einzeltermine nur im Zeitraum", () => {
    const ev = { ...base, recurrence: "NONE" as const, startAt: d("2026-12-10T10:00:00Z"), endAt: d("2026-12-10T11:00:00Z") };
    expect(expandOccurrences([ev], d("2026-12-01"), d("2026-12-31"))).toHaveLength(1);
    expect(expandOccurrences([ev], d("2027-01-01"), d("2027-01-31"))).toHaveLength(0);
  });

  it("expandiert wöchentliche Serien mit korrekter Dauer", () => {
    const ev = { ...base, recurrence: "WEEKLY" as const, startAt: d("2026-12-01T18:00:00Z"), endAt: d("2026-12-01T19:30:00Z") };
    const occ = expandOccurrences([ev], d("2026-12-01"), d("2026-12-29"));
    expect(occ.map((o) => o.occurrenceStart.toISOString().slice(0, 10))).toEqual(["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22"]);
    expect(occ.every((o) => o.occurrenceEnd.getTime() - o.occurrenceStart.getTime() === 90 * 60_000)).toBe(true);
    expect(new Set(occ.map((o) => o.occurrenceKey)).size).toBe(occ.length);
  });

  it("respektiert Intervall und Enddatum", () => {
    const ev = { ...base, recurrence: "DAILY" as const, recurrenceInterval: 2, recurrenceUntil: d("2026-12-07T23:59:59Z"), startAt: d("2026-12-01T08:00:00Z"), endAt: d("2026-12-01T09:00:00Z") };
    const occ = expandOccurrences([ev], d("2026-12-01"), d("2026-12-31"));
    expect(occ.map((o) => o.occurrenceStart.getUTCDate())).toEqual([1, 3, 5, 7]);
  });

  it("findet Serientermine, die vor dem Zeitraum begonnen haben", () => {
    const ev = { ...base, recurrence: "MONTHLY" as const, startAt: d("2026-01-15T12:00:00Z"), endAt: d("2026-01-15T13:00:00Z") };
    const occ = expandOccurrences([ev], d("2026-12-01"), d("2026-12-31"));
    expect(occ).toHaveLength(1);
    expect(occ[0]!.occurrenceStart.toISOString()).toBe("2026-12-15T12:00:00.000Z");
  });
});
