import { db } from "./db";
import { pushToUser } from "./push";

/**
 * Push-Outbox: Benachrichtigungen entstehen in Web-Actions (teils in Transaktionen) und im Discord-Bot.
 * Statt direkt beim Anlegen zu senden, holt dieser Takt im Webprozess alle paar Sekunden neue,
 * noch nicht gepushte Einträge ab, beansprucht sie atomar (mehrere Prozesse möglich) und versendet sie.
 * Einträge älter als 15 Minuten werden nur noch markiert – kein verspäteter Push nach langer Ausfallzeit.
 */
const INTERVAL_MS = 4_000;
const MAX_AGE_MS = 15 * 60_000;

const g = globalThis as unknown as { __nexoraPush?: { timer: ReturnType<typeof setInterval>; running: boolean } };

async function tick() {
  const state = g.__nexoraPush;
  if (!state || state.running) return;
  state.running = true;
  try {
    const cutoff = new Date(Date.now() - MAX_AGE_MS);
    await db.notification.updateMany({ where: { pushedAt: null, createdAt: { lt: cutoff } }, data: { pushedAt: new Date() } });
    const due = await db.notification.findMany({
      where: { pushedAt: null },
      orderBy: { createdAt: "asc" },
      take: 50,
      select: { id: true, userId: true, title: true, body: true, link: true },
    });
    for (const n of due) {
      const claimed = await db.notification.updateMany({ where: { id: n.id, pushedAt: null }, data: { pushedAt: new Date() } });
      if (claimed.count !== 1) continue; // anderer Prozess war schneller
      await pushToUser(n.userId, n).catch(() => undefined);
    }
  } catch {
    // DB kurz nicht erreichbar – nächster Takt
  } finally {
    state.running = false;
  }
}

/** Startet den Push-Takt einmal pro Prozess (Aufruf aus instrumentation.ts). */
export function startPushDispatcher() {
  if (g.__nexoraPush || process.env.PUSH_DISPATCHER === "off") return;
  g.__nexoraPush = { timer: setInterval(tick, INTERVAL_MS), running: false };
  g.__nexoraPush.timer.unref?.();
}
