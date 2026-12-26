/**
 * Supportzeiten: Wochenplan (Mo–So, je ein Zeitfenster), Zeitzone Europe/Berlin.
 * Gemeinsam genutzt von Dashboard (Editor/Vorschau), Ticket-Panel und Bot (Ticket-Eröffnung).
 * Keine Server-Abhängigkeiten – läuft auch im Browser.
 */
import { z } from "zod";
import { t as tt } from "@/lib/i18n";

export const SUPPORT_TZ = "Europe/Berlin";
export const WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"] as const;
const SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"] as const;

const time = z.string().regex(/^([01]\d|2[0-4]):[0-5]\d$/, "Uhrzeit im Format HH:MM");
export const supportDaySchema = z.object({ open: z.boolean(), from: time, to: time });
export const supportHoursSchema = z.array(supportDaySchema).length(7);
export type SupportDay = z.infer<typeof supportDaySchema>;

export const OUTSIDE_MODES = { get info() { return tt("Tickets erlauben, mit Hinweis"); }, get block() { return tt("Keine neuen Tickets"); } } as const;
export type OutsideMode = keyof typeof OUTSIDE_MODES;

export function defaultSupportHours(): SupportDay[] {
  return WEEKDAYS.map((_, i) => (i < 5 ? { open: true, from: "16:00", to: "22:00" } : { open: true, from: "12:00", to: "22:00" }));
}

export function parseSupportHours(raw: unknown): SupportDay[] {
  const r = supportHoursSchema.safeParse(raw);
  return r.success ? r.data : defaultSupportHours();
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Wochentag (0 = Montag) und Minute des Tages in der Support-Zeitzone */
export function localClock(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: SUPPORT_TZ, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  return { day, minute: Number(get("hour")) * 60 + Number(get("minute")) };
}

/** Liegt `minute` am Tag `day` im Fenster? Fenster über Mitternacht (z. B. 18:00–02:00) zählen bis in den Folgetag. */
function inWindow(days: SupportDay[], day: number, minute: number) {
  const d = days[day];
  if (d.open) {
    const from = toMin(d.from), to = toMin(d.to);
    if (from < to ? minute >= from && minute < to : minute >= from) return true;
  }
  const prev = days[(day + 6) % 7];
  if (prev.open) {
    const from = toMin(prev.from), to = toMin(prev.to);
    if (to <= from && minute < to) return true;
  }
  return false;
}

export function isSupportOpen(days: SupportDay[], now = new Date()) {
  const { day, minute } = localClock(now);
  return inWindow(days, day, minute);
}

/** Nächster Beginn eines Zeitfensters als Text, z. B. „heute um 16:00 Uhr“ oder „Montag um 16:00 Uhr“. */
export function nextOpening(days: SupportDay[], now = new Date()): string | null {
  const { day, minute } = localClock(now);
  for (let offset = 0; offset < 8; offset++) {
    const d = days[(day + offset) % 7];
    if (!d.open) continue;
    if (offset === 0 && toMin(d.from) <= minute) continue;
    const when = offset === 0 ? tt("heute") : offset === 1 ? tt("morgen") : tt(WEEKDAYS[(day + offset) % 7]);
    return tt("{0} um {1} Uhr", when, d.from);
  }
  return null;
}

/** Kompakte Wochenübersicht – gleiche Zeiten an Folgetagen werden zusammengefasst (Mo–Fr · 16:00–22:00 Uhr). */
export function scheduleLines(days: SupportDay[]) {
  const label = (d: SupportDay) => (d.open ? tt("{0}–{1} Uhr", d.from, d.to) : tt("geschlossen"));
  const lines: string[] = [];
  let start = 0;
  for (let i = 1; i <= 7; i++) {
    if (i < 7 && label(days[i]) === label(days[start])) continue;
    const span = i - 1 === start ? tt(SHORT[start]) : `${tt(SHORT[start])}–${tt(SHORT[i - 1])}`;
    lines.push(`${span} · ${label(days[start])}`);
    start = i;
  }
  return lines;
}

export type SupportHoursSettings = { supportHoursEnabled: boolean; supportHours: unknown; supportOutsideMode: string; supportOutsideText: string };

/** Status für Panel und Ticket-Eröffnung; null, wenn Supportzeiten ausgeschaltet sind. */
export function supportStatus(s: SupportHoursSettings, now = new Date()) {
  if (!s.supportHoursEnabled) return null;
  const days = parseSupportHours(s.supportHours);
  const open = isSupportOpen(days, now);
  return { open, days, next: open ? null : nextOpening(days, now), mode: (s.supportOutsideMode === "block" ? "block" : "info") as OutsideMode, text: s.supportOutsideText };
}
