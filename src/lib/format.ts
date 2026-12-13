import { format, formatDistanceToNowStrict, isToday, isYesterday } from "date-fns";
import { de } from "date-fns/locale";

export const TZ = "Europe/Berlin";

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  return format(new Date(d), "dd.MM.yyyy", { locale: de });
}
export function fmtDateTime(d: Date | string | null | undefined) {
  if (!d) return "—";
  return format(new Date(d), "dd.MM.yyyy, HH:mm", { locale: de }) + " Uhr";
}
export function fmtTime(d: Date | string) {
  return format(new Date(d), "HH:mm", { locale: de });
}
export function fmtRelative(d: Date | string | null | undefined) {
  if (!d) return "—";
  const date = new Date(d);
  if (Date.now() - date.getTime() < 45_000) return "gerade eben";
  return formatDistanceToNowStrict(date, { addSuffix: true, locale: de });
}
export function fmtDay(d: Date | string) {
  const date = new Date(d);
  if (isToday(date)) return "Heute";
  if (isYesterday(date)) return "Gestern";
  return format(date, "EEEE, d. MMMM", { locale: de });
}
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}
export function ticketNo(n: number) {
  return `#${String(n).padStart(4, "0")}`;
}
export function applicationNo(n: number) {
  return `B-${String(n).padStart(4, "0")}`;
}
export function displayName(u: { firstName?: string | null; lastName?: string | null; username: string } | null | undefined) {
  if (!u) return "—";
  return [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username;
}

/** In Tickets (Web + Discord) wird von Teammitgliedern IMMER nur der Benutzername gezeigt – nie Vor-/Nachname. */
export function ticketName(u: { username: string } | null | undefined) {
  return u?.username ?? "—";
}

export const LABELS = {
  ticketStatus: { OPEN: "Offen", IN_PROGRESS: "In Bearbeitung", WAITING: "Wartet", CLOSED: "Geschlossen", ARCHIVED: "Archiviert" },
  priority: { LOW: "Niedrig", NORMAL: "Normal", HIGH: "Hoch", URGENT: "Dringend" },
  applicationStatus: { NEW: "Neu", IN_REVIEW: "In Prüfung", INTERVIEW: "Gespräch geplant", ACCEPTED: "Angenommen", REJECTED: "Abgelehnt", ON_HOLD: "Zurückgestellt" },
  taskStatus: { OPEN: "Offen", IN_PROGRESS: "In Bearbeitung", WAITING: "Wartet auf Rückmeldung", DONE: "Erledigt", CANCELLED: "Abgebrochen" },
  memberStatus: { ACTIVE: "Aktiv", AWAY: "Abwesend", INACTIVE: "Inaktiv", LEFT: "Ausgetreten" },
  absenceType: { VACATION: "Urlaub", SICK: "Krankheit", OTHER: "Abwesenheit" },
  absenceStatus: { PENDING: "Ausstehend", APPROVED: "Genehmigt", REJECTED: "Abgelehnt", CANCELLED: "Storniert" },
  eventCategory: { MEETING: "Meeting", TEAM_EVENT: "Teamveranstaltung", INTERVIEW: "Bewerbungsgespräch", INTERNAL: "Interne Besprechung", OTHER: "Sonstiges" },
  eventStatus: { PLANNED: "Geplant", CONFIRMED: "Bestätigt", CANCELLED: "Abgesagt", DONE: "Abgeschlossen" },
  participantStatus: { PENDING: "Offen", ACCEPTED: "Zugesagt", DECLINED: "Abgesagt", TENTATIVE: "Vielleicht" },
  recurrence: { NONE: "Keine", DAILY: "Täglich", WEEKLY: "Wöchentlich", MONTHLY: "Monatlich" },
  recordType: { PROMOTION: "Beförderung", DEMOTION: "Degradierung", WARNING: "Verwarnung", FEEDBACK: "Feedback", REVIEW: "Bewertung", TRAINING: "Schulung", TALK: "Mitarbeitergespräch", NOTE: "Notiz" },
  source: { WEB: "Web", DISCORD: "Discord", SYSTEM: "System", API: "API" },
  announcementPriority: { NORMAL: "Normal", IMPORTANT: "Wichtig", CRITICAL: "Kritisch" },
} as const;
