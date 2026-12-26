/** Status-Einbettung für Discord – reine Funktion ohne Datenbank (testbar). */
import { IMPACT_LABEL, PHASE_LABEL, STATE_LABEL, type Impact, type Overall, type Phase, type ServiceState } from "./services";
import { t } from "@/lib/i18n";

export type StatusEmbedInput = {
  overall: Overall;
  services: { key: string; label: string; state: ServiceState; message: string | null }[];
  open: { title: string; impact: string; phase: string; startedAt: Date; updates: { message: string }[] }[];
  lastCheck: string | null;
  stale: boolean;
  statusUrl: string;
};

const STATE_ICON: Record<ServiceState, string> = { ok: "🟢", degraded: "🟡", down: "🔴", unknown: "⚪" };
const OVERALL: Record<Overall["level"], { icon: string; color: number }> = {
  ok: { icon: "🟢", color: 0x3f90ff },
  degraded: { icon: "🟡", color: 0xf5a524 },
  major: { icon: "🔴", color: 0xf0525f },
  maintenance: { icon: "🛠️", color: 0x8b8bff },
};

const unix = (d: Date | string) => Math.floor(new Date(d).getTime() / 1000);

export function buildStatusEmbed(s: StatusEmbedInput) {
  const o = s.stale ? { icon: "⚪", color: 0x6b7280 } : OVERALL[s.overall.level];
  const headline = s.stale ? t("Statusdaten werden gerade nicht aktualisiert") : s.overall.label;
  const services = s.services
    .map((x) => `${STATE_ICON[s.stale ? "unknown" : x.state]} **${x.label}** – ${STATE_LABEL[s.stale ? "unknown" : x.state]}${x.message && !s.stale && x.state !== "ok" ? ` · ${x.message}` : ""}`)
    .join("\n");
  const fields = [{ name: t("Dienste"), value: services.slice(0, 1024) || t("Noch keine Messungen.") }];
  for (const i of s.open.slice(0, 5)) {
    const last = i.updates[0]?.message?.replace(/\s+/g, " ").slice(0, 300);
    fields.push({
      name: `⚠️ ${i.title}`.slice(0, 256),
      value: [t("{0} · {1} · seit <t:{2}:R>", IMPACT_LABEL[i.impact as Impact] ?? i.impact, PHASE_LABEL[i.phase as Phase] ?? i.phase, unix(i.startedAt)), last].filter(Boolean).join("\n").slice(0, 1024),
    });
  }
  if (!s.open.length) fields.push({ name: t("Störungen"), value: t("Aktuell keine Störungen. ✅") });
  return {
    color: o.color,
    title: `${o.icon} ${headline}`,
    description: t("Live-Status von **QwickDesk**. Verlauf, Verfügbarkeit und alle Störungen findest du auf der [Statusseite]({0}).", s.statusUrl),
    fields,
    footer: { text: t("Aktualisiert sich automatisch") },
    ...(s.lastCheck ? { timestamp: new Date(s.lastCheck).toISOString() } : {}),
  };
}

/** Schlüssel für „hat sich etwas geändert?“ – ohne Zeitstempel, damit nicht jede Minute neu geschrieben wird. */
export function statusFingerprint(s: StatusEmbedInput) {
  return JSON.stringify([s.stale, s.overall.level, s.services.map((x) => [x.key, x.state, x.message]), s.open.map((i) => [i.title, i.impact, i.phase, i.updates[0]?.message])]);
}
