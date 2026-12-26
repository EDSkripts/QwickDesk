/** Statusseite: Dienste, Zustände und reine Rechenfunktionen (ohne Datenbank, testbar). */

import { t, intlLocale } from "@/lib/i18n";
export type ServiceState = "ok" | "degraded" | "down" | "unknown";
export type ServiceKey = "web" | "database" | "worker" | "tenants" | "music" | "discord";

export type ServiceDef = { key: ServiceKey; label: string; description: string; optional?: boolean };

export const SERVICES: ServiceDef[] = [
  { key: "web", get label() { return t("Web-Dashboard"); }, get description() { return t("Webseite, Anmeldung und Einstellungen"); } },
  { key: "worker", get label() { return t("Hintergrunddienst"); }, get description() { return t("Erinnerungen, Benachrichtigungen und geplante Aufgaben"); } },
  { key: "tenants", get label() { return t("Server-Dienst"); }, get description() { return t("Eigene Bots und Datenbanken pro Discord-Server"); } },
  { key: "database", get label() { return t("Datenbank"); }, get description() { return t("Speicherung aller Einstellungen und Daten"); } },
  { key: "music", get label() { return t("Musik-Bot"); }, get description() { return t("Musik und Radio in Sprachkanälen"); }, optional: true },
  { key: "discord", get label() { return t("Discord-API"); }, get description() { return t("Verbindung zu Discord (externer Dienst)"); } },
];

export const SERVICE_KEYS = SERVICES.map((s) => s.key);
export const serviceLabel = (key: string) => SERVICES.find((s) => s.key === key)?.label ?? key;

export type CurrentEntry = { state: ServiceState; message?: string | null; latencyMs?: number | null; checkedAt: string; failStreak?: number };
export type CurrentMap = Partial<Record<ServiceKey, CurrentEntry>>;

/** Nach so vielen fehlgeschlagenen Prüfungen in Folge (je 1 Minute) legt der Worker eine Störung an. */
export const AUTO_INCIDENT_AFTER = 3;
/** Älter als das gilt eine Messung als veraltet (Worker läuft vermutlich nicht). */
export const STALE_MS = 3 * 60_000;
export const HISTORY_DAYS = 90;

export const STATE_LABEL: Record<ServiceState, string> = {
  get ok() { return t("Betriebsbereit"); },
  get degraded() { return t("Eingeschränkt"); },
  get down() { return t("Störung"); },
  get unknown() { return t("Keine Daten"); },
};

export const IMPACT_LABEL = { get MINOR() { return t("Geringe Störung"); }, get MAJOR() { return t("Größere Störung"); }, get CRITICAL() { return t("Kritische Störung"); }, get MAINTENANCE() { return t("Wartung"); } } as const;
export const PHASE_LABEL = { get INVESTIGATING() { return t("Wird untersucht"); }, get IDENTIFIED() { return t("Ursache gefunden"); }, get MONITORING() { return t("Wird beobachtet"); }, get RESOLVED() { return t("Behoben"); } } as const;
export type Impact = keyof typeof IMPACT_LABEL;
export type Phase = keyof typeof PHASE_LABEL;

/** Kalendertag in Europe/Berlin als YYYY-MM-DD. */
export function berlinDay(d: Date) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Die letzten n Kalendertage (ältester zuerst), Europe/Berlin. */
export function lastDays(now: Date, n = HISTORY_DAYS) {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(berlinDay(new Date(now.getTime() - i * 86_400_000)));
  return [...new Set(out)];
}

/** Aktueller Zustand eines Dienstes, veraltete Messungen zählen als „Keine Daten“. */
export function effectiveState(entry: CurrentEntry | undefined, now: Date): ServiceState {
  if (!entry) return "unknown";
  if (now.getTime() - new Date(entry.checkedAt).getTime() > STALE_MS) return "unknown";
  return entry.state;
}

export type DayCounts = { okCount: number; degradedCount: number; downCount: number };

/** Verfügbarkeit in Prozent: eingeschränkt zählt halb. null = keine Messung. */
export function uptimePercent(c: DayCounts | undefined | null): number | null {
  if (!c) return null;
  const total = c.okCount + c.degradedCount + c.downCount;
  if (!total) return null;
  return ((c.okCount + c.degradedCount * 0.5) / total) * 100;
}

/** Summe mehrerer Tage → Verfügbarkeit über den Zeitraum. */
export function uptimeOver(days: (DayCounts | undefined)[]) {
  const sum = days.reduce<DayCounts>(
    (a, d) => (d ? { okCount: a.okCount + d.okCount, degradedCount: a.degradedCount + d.degradedCount, downCount: a.downCount + d.downCount } : a),
    { okCount: 0, degradedCount: 0, downCount: 0 },
  );
  return uptimePercent(sum);
}

export type BarLevel = "ok" | "minor" | "major" | "down" | "none";
/** Farbe eines Tagesbalkens aus der Verfügbarkeit. */
export function barLevel(pct: number | null): BarLevel {
  if (pct === null) return "none";
  if (pct >= 99.9) return "ok";
  if (pct >= 99) return "minor";
  if (pct >= 95) return "major";
  return "down";
}

export function formatUptime(pct: number | null) {
  if (pct === null) return "–";
  if (pct >= 99.995) return "100 %";
  return `${(Math.floor(pct * 100) / 100).toLocaleString(intlLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
}

export type Overall = { level: "ok" | "degraded" | "major" | "maintenance"; label: string };

/** Gesamtstatus aus den Diensten und offenen Störungen. */
export function overallStatus(states: ServiceState[], openImpacts: Impact[]): Overall {
  const down = states.filter((s) => s === "down").length;
  if (openImpacts.includes("CRITICAL") || down >= 2) return { level: "major", label: t("Schwere Störung") };
  if (openImpacts.includes("MAJOR") || down === 1) return { level: "major", label: t("Teilweise Störung") };
  if (openImpacts.includes("MINOR") || states.includes("degraded")) return { level: "degraded", label: t("Eingeschränkter Betrieb") };
  if (openImpacts.includes("MAINTENANCE")) return { level: "maintenance", label: t("Wartungsarbeiten") };
  return { level: "ok", label: t("Alle Systeme betriebsbereit") };
}

/** Nächster Fehlerzähler und ob jetzt automatisch eine Störung angelegt bzw. beendet werden soll. */
export function nextStreak(prev: number | undefined, state: ServiceState) {
  const failStreak = state === "down" ? (prev ?? 0) + 1 : 0;
  return { failStreak, openAuto: state === "down" && failStreak === AUTO_INCIDENT_AFTER, closeAuto: state !== "down" && (prev ?? 0) >= AUTO_INCIDENT_AFTER };
}
