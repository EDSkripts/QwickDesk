import { existsSync } from "node:fs";
import { mainDb } from "@/lib/server/db";
import { recordEvent, SYSTEM_ACTOR } from "@/lib/server/events";
import {
  berlinDay, nextStreak, serviceLabel, type CurrentEntry, type CurrentMap, type ServiceKey, type ServiceState,
} from "@/lib/status/services";

/**
 * Prüft alle Dienste (läuft im Haupt-Worker jede Minute), zählt die Ergebnisse pro Tag
 * und legt bei anhaltenden Ausfällen automatisch eine Störung an bzw. beendet sie wieder.
 * Alles in der Hauptdatenbank – auch wenn der Aufruf aus einem Server-Kontext käme.
 */
export const CURRENT_KEY = "status:current";
const HEARTBEAT_MAX_MS = 90_000;

type Check = { state: ServiceState; message?: string | null; latencyMs?: number | null } | null;

function webUrl() {
  if (process.env.STATUS_WEB_URL) return process.env.STATUS_WEB_URL;
  // Im Docker-Netz erreicht der Worker das Dashboard direkt über den Dienstnamen
  if (existsSync("/.dockerenv")) return "http://web:3000/api/health";
  return `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/api/health`;
}

async function timed<T>(fn: () => Promise<T>) {
  const t = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - t };
}

async function checkHttp(url: string, slowMs: number, external = false): Promise<Check> {
  try {
    const { value: res, ms } = await timed(() => fetch(url, { signal: AbortSignal.timeout(10_000), cache: "no-store" }));
    if (!res.ok) return { state: external ? "degraded" : "down", message: `Antwort ${res.status}`, latencyMs: ms };
    return { state: ms > slowMs ? "degraded" : "ok", message: ms > slowMs ? "Antwortet langsam" : null, latencyMs: ms };
  } catch {
    return { state: external ? "degraded" : "down", message: "Nicht erreichbar" };
  }
}

async function checkDatabase(): Promise<Check> {
  try {
    const { ms } = await timed(() => mainDb.$queryRaw`SELECT 1`);
    return { state: ms > 1_000 ? "degraded" : "ok", message: ms > 1_000 ? "Antwortet langsam" : null, latencyMs: ms };
  } catch {
    return { state: "down", message: "Nicht erreichbar" };
  }
}

/** Bot-Prozesse melden sich alle 30 s (BotStatus). Fehlt der Eintrag beim optionalen Musik-Bot, wird er nicht angezeigt. */
async function checkBot(id: "bot" | "music", now: Date): Promise<Check> {
  const s = await mainDb.botStatus.findUnique({ where: { id } });
  if (!s) return id === "music" ? null : { state: "down", message: "Bot wurde noch nicht gestartet" };
  const fresh = !!s.lastHeartbeat && now.getTime() - s.lastHeartbeat.getTime() < HEARTBEAT_MAX_MS;
  if (!fresh) return { state: "down", message: s.lastError ? "Offline" : "Keine Rückmeldung" };
  if (!s.online) return { state: "down", message: "Offline" };
  return { state: s.ping && s.ping > 1_000 ? "degraded" : "ok", message: s.ping && s.ping > 1_000 ? "Hohe Verzögerung zu Discord" : null, latencyMs: s.ping ?? null };
}

/** Herzschlag in den Einstellungen (Worker/Server-Dienst). Ohne Eintrag ist der Dienst hier nicht im Einsatz. */
async function checkHeartbeat(key: string, now: Date): Promise<Check> {
  const row = await mainDb.setting.findUnique({ where: { key } });
  const hb = (row?.value as { heartbeat?: string } | null)?.heartbeat;
  if (!hb) return null;
  return now.getTime() - new Date(hb).getTime() < HEARTBEAT_MAX_MS ? { state: "ok" } : { state: "down", message: "Keine Rückmeldung" };
}

async function runChecks(now: Date): Promise<Partial<Record<ServiceKey, Check>>> {
  const [web, database, bot, music, tenants, discord] = await Promise.all([
    checkHttp(webUrl(), 3_000),
    checkDatabase(),
    checkBot("bot", now).catch(() => ({ state: "down" as const, message: "Nicht prüfbar" })),
    checkBot("music", now).catch(() => null),
    checkHeartbeat("tenants", now).catch(() => null),
    checkHttp("https://discord.com/api/v10/gateway", 3_000, true),
  ]);
  // Der Worker misst selbst – läuft dieser Code, ist er betriebsbereit
  return { web, database, bot, music, tenants, discord, worker: { state: "ok" } };
}

const COUNTER = { ok: "okCount", degraded: "degradedCount", down: "downCount" } as const;

export async function recordStatusChecks(now = new Date()) {
  const checks = await runChecks(now);
  const prevRow = await mainDb.setting.findUnique({ where: { key: CURRENT_KEY } });
  const prev = (prevRow?.value ?? {}) as CurrentMap;
  const current: CurrentMap = {};
  const day = berlinDay(now);

  for (const [key, check] of Object.entries(checks) as [ServiceKey, Check][]) {
    if (!check || check.state === "unknown") continue;
    const streak = nextStreak(prev[key]?.failStreak, check.state);
    const entry: CurrentEntry = { state: check.state, message: check.message ?? null, latencyMs: check.latencyMs ?? null, checkedAt: now.toISOString(), failStreak: streak.failStreak };
    current[key] = entry;

    const field = COUNTER[check.state];
    await mainDb.statusDaily.upsert({
      where: { service_day: { service: key, day } },
      create: { service: key, day, [field]: 1 },
      update: { [field]: { increment: 1 } },
    });

    // Externe Dienste (Discord) erzeugen keine eigenen Störungen
    if (key === "discord") continue;
    if (streak.openAuto) await openAutoIncident(key, check.message ?? null, now);
    if (streak.closeAuto) await closeAutoIncidents(key, now);
  }

  await mainDb.setting.upsert({ where: { key: CURRENT_KEY }, create: { key: CURRENT_KEY, value: current }, update: { value: current } });
  return current;
}

async function openAutoIncident(key: ServiceKey, message: string | null, now: Date) {
  const open = await mainDb.statusIncident.findMany({ where: { auto: true, resolvedAt: null }, select: { services: true } });
  if (open.some((i) => (i.services as string[]).includes(key))) return;
  const label = serviceLabel(key);
  await mainDb.statusIncident.create({
    data: {
      title: `${label}: Störung`, impact: key === "web" || key === "database" || key === "bot" ? "MAJOR" : "MINOR",
      phase: "INVESTIGATING", services: [key], auto: true, startedAt: now,
      updates: { create: { phase: "INVESTIGATING", message: `Unsere Überwachung meldet, dass „${label}“ seit einigen Minuten nicht richtig funktioniert${message ? ` (${message})` : ""}. Wir prüfen das.`, createdAt: now } },
    },
  });
  await recordEvent({ type: "status_incident", category: "system", module: "Statusseite", actor: SYSTEM_ACTOR, source: "SYSTEM", severity: "ERROR", summary: `Störung erkannt: ${label}${message ? ` – ${message}` : ""}` }, mainDb).catch(() => undefined);
}

async function closeAutoIncidents(key: ServiceKey, now: Date) {
  const open = await mainDb.statusIncident.findMany({ where: { auto: true, resolvedAt: null } });
  const label = serviceLabel(key);
  for (const i of open.filter((x) => (x.services as string[]).includes(key))) {
    await mainDb.statusIncident.update({
      where: { id: i.id },
      data: { phase: "RESOLVED", resolvedAt: now, updates: { create: { phase: "RESOLVED", message: `„${label}“ funktioniert wieder normal.`, createdAt: now } } },
    });
    await recordEvent({ type: "status_incident", category: "system", module: "Statusseite", actor: SYSTEM_ACTOR, source: "SYSTEM", severity: "SUCCESS", summary: `Störung behoben: ${label}` }, mainDb).catch(() => undefined);
  }
}

/** Messungen älter als ein Jahr löschen (läuft mit der Aufbewahrung). */
export async function cleanupStatusHistory(now = new Date()) {
  const cutoff = berlinDay(new Date(now.getTime() - 366 * 86_400_000));
  const { count } = await mainDb.statusDaily.deleteMany({ where: { day: { lt: cutoff } } });
  return count;
}
