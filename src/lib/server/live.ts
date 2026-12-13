import "server-only";
import { db } from "./db";

/**
 * Änderungssignal für die Echtzeit-Synchronisierung zwischen Web, Apps und Discord-Bot.
 *
 * Web, Bot und Worker schreiben in dieselbe Datenbank, aber in getrennten Prozessen – ein
 * In-Memory-Event würde Änderungen aus dem Bot nicht sehen. Deshalb prüft EIN gemeinsamer
 * Abfrage-Takt pro Server-Prozess die jüngsten Zeitstempel der relevanten Tabellen und leitet
 * daraus eine Versionskennung ab. Alle verbundenen Clients (SSE) teilen sich diese eine Abfrage.
 *
 * Es werden nur Zeitstempel übertragen, keine Inhalte: Der Client lädt bei einer neuen Version
 * die Seite neu und bekommt dabei nur, was seine Rechte erlauben.
 */

const POLL_MS = 2_000;

type Listener = (version: string) => void;

type LiveState = { version: string; listeners: Set<Listener>; timer: ReturnType<typeof setInterval> | null; running: boolean };
const g = globalThis as unknown as { __nexoraLive?: LiveState };
const state: LiveState = (g.__nexoraLive ??= { version: "", listeners: new Set(), timer: null, running: false });

const ts = (d: Date | null | undefined) => (d ? d.getTime() : 0);

/** Liest die aktuelle Datenversion (max. Zeitstempel über alle synchronisierten Bereiche). */
export async function readVersion(): Promise<string> {
  const latest = <T extends { createdAt?: Date; updatedAt?: Date }>(p: Promise<T | null>) => p.catch(() => null);
  const byCreated = { orderBy: { createdAt: "desc" as const }, select: { createdAt: true } };
  const byUpdated = { orderBy: { updatedAt: "desc" as const }, select: { updatedAt: true } };
  const rows = await Promise.all([
    latest(db.auditLog.findFirst(byCreated)),
    latest(db.systemEvent.findFirst(byCreated)),
    latest(db.ticketMessage.findFirst(byCreated)),
    latest(db.chatMessage.findFirst(byCreated)),
    latest(db.notification.findFirst(byCreated)),
    latest(db.internalMessage.findFirst(byCreated)),
    latest(db.ticket.findFirst(byUpdated)),
    latest(db.task.findFirst(byUpdated)),
    latest(db.application.findFirst(byUpdated)),
    latest(db.calendarEvent.findFirst(byUpdated)),
    latest(db.announcement.findFirst(byUpdated)),
    latest(db.absence.findFirst(byUpdated)),
    latest(db.document.findFirst(byUpdated)),
    latest(db.botStatus.findFirst(byUpdated)),
  ]);
  return rows.map((r) => ts(r ? ("createdAt" in r ? r.createdAt : r.updatedAt) : null).toString(36)).join(".");
}

async function tick() {
  if (state.running) return;
  state.running = true;
  try {
    const v = await readVersion();
    if (v !== state.version) {
      state.version = v;
      for (const l of state.listeners) l(v);
    }
  } catch {
    // DB kurz nicht erreichbar – nächster Takt versucht es erneut
  } finally {
    state.running = false;
  }
}

/** Meldet einen Listener an; der Abfrage-Takt läuft nur, solange mindestens ein Client verbunden ist. */
export function subscribe(listener: Listener): () => void {
  state.listeners.add(listener);
  if (!state.timer) {
    state.timer = setInterval(tick, POLL_MS);
    void tick();
  }
  return () => {
    state.listeners.delete(listener);
    if (state.listeners.size === 0 && state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
  };
}

export function currentVersion() {
  return state.version;
}
