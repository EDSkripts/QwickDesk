/** Geplante Wartungsarbeiten: Typen und reine Rechenfunktionen (ohne Datenbank, testbar). */
import { SERVICE_KEYS, serviceLabel } from "./services";
import { t as tt, intlLocale } from "@/lib/i18n";

export type Maintenance = {
  id: string;
  title: string;
  message: string;
  /** ISO-Zeitpunkte */
  startsAt: string;
  endsAt: string;
  services: string[];
  createdAt: string;
  canceledAt?: string | null;
  completedAt?: string | null;
};

export type MaintenancePhase = "scheduled" | "active" | "completed" | "canceled";

export const MAINTENANCE_PHASE_LABEL: Record<MaintenancePhase, string> = {
  get scheduled() { return tt("Geplant"); },
  get active() { return tt("Läuft gerade"); },
  get completed() { return tt("Abgeschlossen"); },
  get canceled() { return tt("Abgesagt"); },
};

/** So lange vor dem Start erscheint der Hinweis im Dashboard und auf der Startseite. */
export const BANNER_HORIZON_MS = 72 * 3600_000;
/** So lange nach dem Ende bleibt eine Wartung im Discord-Kanal aktuell (danach wird die Nachricht nicht mehr bearbeitet). */
export const DISCORD_KEEP_MS = 14 * 24 * 3600_000;

const t = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : NaN);

export function maintenancePhase(m: Maintenance, now = Date.now()): MaintenancePhase {
  if (m.canceledAt) return "canceled";
  if (m.completedAt || now >= t(m.endsAt)) return "completed";
  return now >= t(m.startsAt) ? "active" : "scheduled";
}

/** Tatsächliches Ende: vorzeitig beendet oder geplant. */
export function maintenanceEnd(m: Maintenance) {
  return m.completedAt && t(m.completedAt) < t(m.endsAt) ? m.completedAt : m.endsAt;
}

/** Gespeichertes JSON robust einlesen. */
export function parseMaintenances(raw: unknown): Maintenance[] {
  if (!Array.isArray(raw)) return [];
  const out: Maintenance[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const m = r as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);
    const startsAt = iso(m.startsAt), endsAt = iso(m.endsAt);
    if (!str(m.id) || !str(m.title) || !startsAt || !endsAt) continue;
    out.push({
      id: str(m.id), title: str(m.title), message: str(m.message), startsAt, endsAt,
      services: Array.isArray(m.services) ? m.services.filter((s): s is string => typeof s === "string" && (SERVICE_KEYS as string[]).includes(s)) : [],
      createdAt: iso(m.createdAt) ?? startsAt, canceledAt: iso(m.canceledAt), completedAt: iso(m.completedAt),
    });
  }
  return out;
}

/** Geplante und laufende Wartungen, die nächste zuerst. */
export function openMaintenances(list: Maintenance[], now = Date.now()) {
  return list.filter((m) => ["scheduled", "active"].includes(maintenancePhase(m, now))).sort((a, b) => t(a.startsAt) - t(b.startsAt));
}

/** Wartung für den Hinweis im Dashboard/auf der Startseite: läuft gerade oder beginnt in den nächsten 72 Stunden. */
export function bannerMaintenance(list: Maintenance[], now = Date.now()) {
  return openMaintenances(list, now).find((m) => maintenancePhase(m, now) === "active" || t(m.startsAt) - now <= BANNER_HORIZON_MS) ?? null;
}

export const servicesText = (m: Maintenance) => (m.services.length ? m.services.map(serviceLabel).join(", ") : tt("Alle Dienste"));

/** Datum/Uhrzeit für Hinweise, deutsche Zeit. */
export function fmtMaintenanceTime(iso: string) {
  return new Intl.DateTimeFormat(intlLocale(), { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) + tt(" Uhr");
}

/** Zeitraum kurz: „Sa., 27.12., 02:00 Uhr – 04:00 Uhr“ */
export function fmtMaintenanceRange(m: Maintenance) {
  const a = fmtMaintenanceTime(m.startsAt);
  const endIso = maintenanceEnd(m);
  const sameDay = new Date(m.startsAt).toLocaleDateString(intlLocale(), { timeZone: "Europe/Berlin" }) === new Date(endIso).toLocaleDateString(intlLocale(), { timeZone: "Europe/Berlin" });
  const b = sameDay
    ? new Intl.DateTimeFormat(intlLocale(), { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(endIso)) + tt(" Uhr")
    : fmtMaintenanceTime(endIso);
  return `${a} – ${b}`;
}

/** Fingerabdruck für den Discord-Abgleich: ändert sich nur, wenn sich am Beitrag etwas ändert. */
export function maintenanceFingerprint(m: Maintenance, now = Date.now()) {
  return JSON.stringify([maintenancePhase(m, now), m.title, m.message, m.startsAt, m.endsAt, m.services, m.completedAt ?? null]);
}

const PHASE_STYLE: Record<MaintenancePhase, { icon: string; color: number }> = {
  scheduled: { icon: "🗓️", color: 0x3f90ff },
  active: { icon: "🛠️", color: 0xf5a524 },
  completed: { icon: "✅", color: 0x22c55e },
  canceled: { icon: "🚫", color: 0x6b7280 },
};

/** Discord-Einbettung für eine Wartung – reine Funktion (testbar). */
export function buildMaintenanceEmbed(m: Maintenance, now = Date.now()) {
  const phase = maintenancePhase(m, now);
  const st = PHASE_STYLE[phase];
  const unix = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);
  const endIso = maintenanceEnd(m);
  return {
    title: `${st.icon} ${m.title}`.slice(0, 256),
    description: (m.message || tt("Wir führen Wartungsarbeiten an QwickDesk durch.")).slice(0, 3500),
    color: st.color,
    fields: [
      { name: "Status", value: MAINTENANCE_PHASE_LABEL[phase], inline: true },
      { name: tt("Beginn"), value: `<t:${unix(m.startsAt)}:f>`, inline: true },
      { name: phase === "completed" && m.completedAt ? tt("Beendet") : tt("Ende"), value: `<t:${unix(endIso)}:f>`, inline: true },
      { name: tt("Betroffen"), value: servicesText(m).slice(0, 1024) },
    ],
    footer: { text: tt("QwickDesk · Wartungsarbeiten") },
    timestamp: new Date(m.startsAt).toISOString(),
  };
}
