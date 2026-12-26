/** Wann der Bot am Termintag im Ticketkanal pingt (deutsche Zeit). */
import { t, intlLocale } from "@/lib/i18n";
const TZ = "Europe/Berlin";
export const TICKET_PING_HOUR = 8;

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const hour = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(d));

/**
 * Fällig, wenn heute (Berlin) der Termintag ist, der Termin noch nicht vorbei ist und
 * es 8 Uhr oder später ist – bei frühen Terminen spätestens 60 Minuten vorher.
 */
export function ticketPingDue(start: Date, end: Date, now: Date) {
  if (now >= end) return false;
  if (ymd(now) !== ymd(start)) return false;
  return hour(now) >= TICKET_PING_HOUR || start.getTime() - now.getTime() <= 60 * 60_000;
}

/** Geschlossenes Ticket nach `minutes` Minuten archivieren (0 = aus) */
export function autoArchiveDue(closedAt: Date | null, minutes: number, now: Date) {
  return !!closedAt && minutes > 0 && now.getTime() - closedAt.getTime() >= minutes * 60_000;
}

/** „17.12.2026, 16:30 Uhr“ immer in deutscher Zeit – unabhängig von der Zeitzone des Servers */
export function fmtBerlin(d: Date) {
  return new Intl.DateTimeFormat(intlLocale(), { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d) + t(" Uhr");
}
