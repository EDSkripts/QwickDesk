import { trs } from "@/lib/i18n/stored";
import { mainDb } from "@/lib/server/db";
import { CURRENT_KEY } from "@/lib/server/status-checks";
import {
  HISTORY_DAYS, SERVICES, effectiveState, lastDays, overallStatus,
  type CurrentMap, type DayCounts, type Impact, type ServiceState,
} from "@/lib/status/services";

/** Alles für die Statusseite – immer aus der Hauptdatenbank. */
export async function loadStatusPage(now = new Date(), historyDays = 14) {
  const days = lastDays(now, HISTORY_DAYS);
  const [currentRow, daily, open, recent] = await Promise.all([
    mainDb.setting.findUnique({ where: { key: CURRENT_KEY } }),
    mainDb.statusDaily.findMany({ where: { day: { gte: days[0] } } }),
    mainDb.statusIncident.findMany({ where: { resolvedAt: null }, orderBy: { startedAt: "desc" }, include: { updates: { orderBy: { createdAt: "desc" } } } }),
    mainDb.statusIncident.findMany({
      where: { resolvedAt: { not: null, gte: new Date(now.getTime() - historyDays * 86_400_000) } },
      orderBy: { startedAt: "desc" }, take: 50, include: { updates: { orderBy: { createdAt: "desc" } } },
    }),
  ]);
  const current = (currentRow?.value ?? {}) as CurrentMap;

  const byService = new Map<string, Map<string, DayCounts>>();
  for (const d of daily) {
    if (!byService.has(d.service)) byService.set(d.service, new Map());
    byService.get(d.service)!.set(d.day, d);
  }

  // Optionale Dienste (Musik-Bot) nur zeigen, wenn es Messungen gibt
  const services = SERVICES.filter((s) => !s.optional || current[s.key] || byService.has(s.key)).map((s) => {
    const state: ServiceState = effectiveState(current[s.key], now);
    const history = days.map((day) => ({ day, counts: byService.get(s.key)?.get(day) }));
    return { ...s, state, message: trs(current[s.key]?.message ?? null), history };
  });

  const lastCheck = Object.values(current).map((c) => c?.checkedAt).filter(Boolean).sort().at(-1) ?? null;
  const overall = overallStatus(services.filter((s) => s.key !== "discord").map((s) => s.state), open.map((i) => i.impact as Impact));
  const stale = !lastCheck || now.getTime() - new Date(lastCheck).getTime() > 3 * 60_000;

  return { services, open, recent, overall, lastCheck, stale, days };
}

export type StatusPageData = Awaited<ReturnType<typeof loadStatusPage>>;

/** Nur der Gesamtstatus (für die Startseite) – leichtgewichtig, ohne Verlauf. */
export async function loadOverallStatus(now = new Date()) {
  const [currentRow, open] = await Promise.all([
    mainDb.setting.findUnique({ where: { key: CURRENT_KEY } }),
    mainDb.statusIncident.findMany({ where: { resolvedAt: null }, select: { impact: true } }),
  ]);
  const current = (currentRow?.value ?? {}) as CurrentMap;
  const states = SERVICES.filter((s) => s.key !== "discord" && current[s.key]).map((s) => effectiveState(current[s.key], now));
  if (!states.length && !open.length) return null; // noch keine Messungen
  return overallStatus(states, open.map((i) => i.impact as Impact));
}
