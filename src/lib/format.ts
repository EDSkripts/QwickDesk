import { format, formatDistanceToNowStrict, isToday, isYesterday } from "date-fns";
import { t, getLocale } from "@/lib/i18n";
import { de, enGB } from "date-fns/locale";

/** Sprache und Datumsmuster passend zur gewählten Sprache („dd.MM.yyyy“ → „dd MMM yyyy“) */
export const dfLocale = () => (getLocale() === "de" ? de : enGB);
export const pat = (p: string) =>
  getLocale() === "de" ? p : p.replace("dd.MM.yyyy", "dd MMM yyyy").replace("dd.MM.", "dd MMM").replace(/\bd\. (?=M)/g, "d ");

export const TZ = "Europe/Berlin";

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  return format(new Date(d), pat("dd.MM.yyyy"), { locale: dfLocale() });
}
export function fmtDateTime(d: Date | string | null | undefined) {
  if (!d) return "—";
  return format(new Date(d), pat("dd.MM.yyyy, HH:mm"), { locale: dfLocale() }) + t(" Uhr").trimEnd();
}
export function fmtTime(d: Date | string) {
  return format(new Date(d), pat("HH:mm"), { locale: dfLocale() });
}
export function fmtRelative(d: Date | string | null | undefined) {
  if (!d) return "—";
  const date = new Date(d);
  if (Date.now() - date.getTime() < 45_000) return t("gerade eben");
  return formatDistanceToNowStrict(date, { addSuffix: true, locale: dfLocale() });
}
export function fmtDay(d: Date | string) {
  const date = new Date(d);
  if (isToday(date)) return t("Heute");
  if (isYesterday(date)) return t("Gestern");
  return format(date, pat("EEEE, d. MMMM"), { locale: dfLocale() });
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
  ticketStatus: { get OPEN() { return t("Offen"); }, get IN_PROGRESS() { return t("In Bearbeitung"); }, get WAITING() { return t("Wartet"); }, get CLOSED() { return t("Geschlossen"); }, get ARCHIVED() { return t("Archiviert"); } },
  priority: { get LOW() { return t("Niedrig"); }, NORMAL: "Normal", get HIGH() { return t("Hoch"); }, get URGENT() { return t("Dringend"); } },
  applicationStatus: { get NEW() { return t("Neu"); }, get IN_REVIEW() { return t("In Prüfung"); }, get INTERVIEW() { return t("Gespräch geplant"); }, get ACCEPTED() { return t("Angenommen"); }, get REJECTED() { return t("Abgelehnt"); }, get ON_HOLD() { return t("Zurückgestellt"); } },
  taskStatus: { get OPEN() { return t("Offen"); }, get IN_PROGRESS() { return t("In Bearbeitung"); }, get WAITING() { return t("Wartet auf Rückmeldung"); }, get DONE() { return t("Erledigt"); }, get CANCELLED() { return t("Abgebrochen"); } },
  memberStatus: { get ACTIVE() { return t("Aktiv"); }, get AWAY() { return t("Abwesend"); }, get INACTIVE() { return t("Inaktiv"); }, get LEFT() { return t("Ausgetreten"); } },
  absenceType: { get VACATION() { return t("Urlaub"); }, get SICK() { return t("Krankheit"); }, get OTHER() { return t("Abwesenheit"); } },
  absenceStatus: { get PENDING() { return t("Ausstehend"); }, get APPROVED() { return t("Genehmigt"); }, get REJECTED() { return t("Abgelehnt"); }, get CANCELLED() { return t("Storniert"); } },
  eventCategory: { MEETING: "Meeting", get TEAM_EVENT() { return t("Teamveranstaltung"); }, get INTERVIEW() { return t("Bewerbungsgespräch"); }, get INTERNAL() { return t("Interne Besprechung"); }, get OTHER() { return t("Sonstiges"); } },
  eventStatus: { get PLANNED() { return t("Geplant"); }, get CONFIRMED() { return t("Bestätigt"); }, get CANCELLED() { return t("Abgesagt"); }, get DONE() { return t("Abgeschlossen"); } },
  participantStatus: { get PENDING() { return t("Offen"); }, get ACCEPTED() { return t("Zugesagt"); }, get DECLINED() { return t("Abgesagt"); }, get TENTATIVE() { return t("Vielleicht"); } },
  recurrence: { get NONE() { return t("Keine"); }, get DAILY() { return t("Täglich"); }, get WEEKLY() { return t("Wöchentlich"); }, get MONTHLY() { return t("Monatlich"); } },
  recordType: { get PROMOTION() { return t("Beförderung"); }, get DEMOTION() { return t("Degradierung"); }, get WARNING() { return t("Verwarnung"); }, FEEDBACK: "Feedback", get REVIEW() { return t("Bewertung"); }, get TRAINING() { return t("Schulung"); }, get TALK() { return t("Mitarbeitergespräch"); }, get NOTE() { return t("Notiz"); } },
  source: { WEB: "Web", DISCORD: "Discord", SYSTEM: "System", API: "API" },
  announcementPriority: { NORMAL: "Normal", get IMPORTANT() { return t("Wichtig"); }, get CRITICAL() { return t("Kritisch"); } },
} as const;
