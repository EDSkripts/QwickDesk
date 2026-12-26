import { setProcessLocale } from "@/lib/i18n/register";
import "dotenv/config";
import { t as tt } from "@/lib/i18n";
import { installDnsResilience } from "@/lib/server/dns-resilience";
import { db } from "@/lib/server/db";
import { recordError, recordEvent, SYSTEM_ACTOR } from "@/lib/server/events";

installDnsResilience(); // DNS-Aussetzer am VPS abfangen
import { processWebhookQueue } from "@/lib/server/reporting";
import { cleanupStatusHistory, recordStatusChecks } from "@/lib/server/status-checks";
import { enqueueDiscord, notifyUsers } from "@/lib/server/notify";
import { cleanupRateLimits } from "@/lib/server/rate-limit";
import { getSetting } from "@/lib/server/settings";
import { deleteStoredFile } from "@/lib/server/storage";
import { expandOccurrences } from "@/lib/recurrence";
import { anonymizeApplication } from "@/lib/services/applications";
import { fmtDateTime, ticketNo } from "@/lib/format";
import { autoArchiveDue, fmtBerlin, ticketPingDue } from "@/lib/ticket-ping";
import { setTicketStatus } from "@/lib/services/tickets";

/**
 * QwickDesk Worker – Hintergrundaufgaben:
 *  • Webhook-Report-Queue ausliefern (alle 5 s)
 *  • Termin-Erinnerungen (jede Minute, ohne Doppel-Erinnerungen dank lastReminderFor)
 *  • Datenschutz-/Aufbewahrungsfristen und Aufräumarbeiten (stündlich)
 *  • Heartbeat für die Statusanzeige im Dashboard
 *  • Statusseite: alle Dienste jede Minute prüfen (nur der Haupt-Worker, nicht die Server-Worker)
 */
const DAY = 86_400_000;
let stopping = false;

async function beat() {
  // Sprache des Servers für Benachrichtigungen (Änderungen im Dashboard kommen so ohne Neustart an)
  const s = await db.discordSettings.findUnique({ where: { id: "default" }, select: { botLocale: true } });
  setProcessLocale(s?.botLocale);
  const value = { heartbeat: new Date().toISOString(), pid: process.pid };
  await db.setting.upsert({ where: { key: "worker" }, create: { key: "worker", value }, update: { value } });
}

export async function sendReminders(now = new Date()) {
  const horizon = new Date(now.getTime() + 24 * 60 * 60_000); // max. Vorlauf: 24 h
  const events = await db.calendarEvent.findMany({
    where: {
      reminderMinutes: { not: null }, status: { not: "CANCELLED" },
      OR: [
        { recurrence: "NONE", startAt: { gt: now, lte: horizon } },
        { recurrence: { not: "NONE" }, startAt: { lte: horizon }, OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: now } }] },
      ],
    },
    include: { participants: true },
  });
  let sent = 0;
  for (const occ of expandOccurrences(events, now, horizon)) {
    const start = occ.occurrenceStart;
    const due = start.getTime() - (occ.reminderMinutes ?? 0) * 60_000;
    if (start <= now || due > now.getTime()) continue;
    // atomar: nur eine Worker-Instanz gewinnt, und jede Instanz eines Serientermins wird genau einmal erinnert
    const won = await db.calendarEvent.updateMany({
      where: { id: occ.id, OR: [{ lastReminderFor: null }, { lastReminderFor: { lt: start } }] },
      data: { lastReminderFor: start },
    });
    if (!won.count) continue;
    const userIds = occ.participants.filter((p) => p.status !== "DECLINED").map((p) => p.userId);
    if (!userIds.length && occ.creatorId) userIds.push(occ.creatorId);
    await notifyUsers(userIds, { type: "event", title: tt("Erinnerung: {0}", occ.title), body: tt("Beginnt {0}", fmtDateTime(start)), link: `/calendar?date=${start.toISOString().slice(0, 10)}&event=${occ.id}` });
    if (occ.notifyDiscord && occ.visibility === "TEAM") {
      await enqueueDiscord("event.reminder", { eventId: occ.id, occurrence: start.toISOString() }, `reminder:${occ.id}:${start.toISOString()}`);
    }
    sent++;
  }
  return sent;
}

/** Ticket-Termine: am Termintag Ersteller + Bearbeiter im Ticketkanal pingen (je Instanz genau einmal) */
export async function ticketEventPings(now = new Date()) {
  const from = new Date(now.getTime() - 2 * DAY);
  const to = new Date(now.getTime() + 2 * DAY);
  const events = await db.calendarEvent.findMany({
    where: {
      ticketId: { not: null }, status: { not: "CANCELLED" },
      ticket: { status: { notIn: ["CLOSED", "ARCHIVED"] } },
      OR: [
        { recurrence: "NONE", endAt: { gt: now }, startAt: { lte: to } },
        { recurrence: { not: "NONE" }, startAt: { lte: to }, OR: [{ recurrenceUntil: null }, { recurrenceUntil: { gte: from } }] },
      ],
    },
    include: { participants: true, ticket: { select: { id: true, number: true, assigneeId: true } } },
  });
  let sent = 0;
  for (const occ of expandOccurrences(events, from, to)) {
    const start = occ.occurrenceStart;
    const end = new Date(start.getTime() + (occ.endAt.getTime() - occ.startAt.getTime()));
    if (!ticketPingDue(start, end, now)) continue;
    const won = await db.calendarEvent.updateMany({
      where: { id: occ.id, OR: [{ ticketPingFor: null }, { ticketPingFor: { lt: start } }] },
      data: { ticketPingFor: start },
    });
    if (!won.count || !occ.ticket) continue;
    const when = occ.allDay ? tt("ganztägig") : fmtBerlin(start);
    await db.ticketMessage.create({
      data: { ticketId: occ.ticket.id, source: "SYSTEM", authorName: "System", isStaff: true, syncStatus: "NOT_REQUIRED", content: tt("Termin heute: {0} ({1}) – Ersteller und Bearbeiter wurden gepingt.", occ.title, when) },
    });
    if (occ.ticket.assigneeId) {
      await notifyUsers([occ.ticket.assigneeId], { type: "event", title: tt("Heute: {0}", occ.title), body: `${ticketNo(occ.ticket.number)} · ${when}`, link: `/tickets/${occ.ticket.number}` });
    }
    await enqueueDiscord("ticket.event_ping", { ticketId: occ.ticket.id, title: occ.title, start: start.toISOString(), allDay: occ.allDay }, `ticket-ping:${occ.id}:${start.toISOString()}`);
    sent++;
  }
  return sent;
}

/** Geschlossene Tickets nach der eingestellten Zeit automatisch archivieren (Kanal wird vom Bot gelöscht) */
export async function autoArchiveTickets(now = new Date()) {
  const s = await db.discordSettings.findUnique({ where: { id: "default" }, select: { ticketAutoArchiveMinutes: true } });
  const minutes = s?.ticketAutoArchiveMinutes ?? 0;
  if (minutes <= 0) return 0;
  const due = await db.ticket.findMany({ where: { status: "CLOSED", closedAt: { lte: new Date(now.getTime() - minutes * 60_000) } }, select: { id: true, closedAt: true }, take: 50 });
  let n = 0;
  for (const t of due) {
    if (!autoArchiveDue(t.closedAt, minutes, now)) continue;
    await setTicketStatus({ ticketId: t.id, status: "ARCHIVED", actor: { id: null, label: tt("Automatisch") }, source: "SYSTEM" });
    n++;
  }
  return n;
}

export async function retention(now = new Date()) {
  const p = await getSetting("privacy");
  const before = (days: number) => new Date(now.getTime() - days * DAY);
  const result: Record<string, number> = {};

  const apps = await db.application.findMany({ where: { anonymizedAt: null, retentionUntil: { lt: now } }, select: { id: true }, take: 200 });
  for (const a of apps) await anonymizeApplication(a.id, SYSTEM_ACTOR);
  result.bewerbungenAnonymisiert = apps.length;

  if (p.ticketRetentionDays > 0) {
    const old = await db.ticket.findMany({ where: { status: "ARCHIVED", archivedAt: { lt: before(p.ticketRetentionDays) } }, include: { messages: { include: { attachments: true } } }, take: 200 });
    for (const t of old) {
      await db.ticket.delete({ where: { id: t.id } });
      for (const a of t.messages.flatMap((m) => m.attachments)) await deleteStoredFile(a.storagePath).catch(() => undefined);
    }
    result.ticketsGelöscht = old.length;
  }

  result.auditGelöscht = (await db.auditLog.deleteMany({ where: { createdAt: { lt: before(p.auditRetentionDays) } } })).count;
  result.ereignisseGelöscht = (await db.systemEvent.deleteMany({ where: { createdAt: { lt: before(p.auditRetentionDays) } } })).count;
  result.reportsGelöscht = (await db.webhookQueue.deleteMany({ where: { status: { in: ["SENT", "SKIPPED"] }, createdAt: { lt: before(p.webhookRetentionDays) } } })).count;
  result.discordAufträgeGelöscht = (await db.discordOutbox.deleteMany({ where: { status: "SENT", createdAt: { lt: before(p.webhookRetentionDays) } } })).count;
  result.sitzungenGelöscht = (await db.session.deleteMany({ where: { OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: before(7) } }] } })).count;
  await db.passwordResetToken.deleteMany({ where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] } });
  await db.loginAttempt.deleteMany({ where: { createdAt: { lt: before(30) } } });
  await db.notification.deleteMany({ where: { readAt: { lt: before(90) } } });
  await cleanupRateLimits();

  // Nie abgeschickte Entwurfsanhänge (Ticketantworten) nach 24 h entfernen
  const orphans = await db.attachment.findMany({ where: { ticketMessageId: null, taskId: null, documentId: null, createdAt: { lt: before(1) } }, take: 500 });
  for (const a of orphans) {
    await db.attachment.delete({ where: { id: a.id } });
    await deleteStoredFile(a.storagePath).catch(() => undefined);
  }
  result.entwürfeGelöscht = orphans.length;

  const total = Object.values(result).reduce((s, n) => s + n, 0);
  if (total > 0) {
    await recordEvent({
      type: "retention_run", category: "system", module: "Worker", actor: SYSTEM_ACTOR, source: "SYSTEM", report: false,
      summary: tt("Aufbewahrungsfristen angewendet ({0} Datensätze bereinigt)", total), audit: { action: "retention", newValue: result },
    });
  }
  return result;
}

function every(ms: number, name: string, fn: () => Promise<unknown>) {
  let running = false;
  const tick = async () => {
    if (running || stopping) return;
    running = true;
    try { await fn(); } catch (e) { await recordError("worker", e, name); } finally { running = false; }
  };
  void tick();
  return setInterval(tick, ms);
}

async function main() {
  await db.$queryRaw`SELECT 1`;
  console.log(`[worker] gestartet (PID ${process.pid}) – Webhook ${process.env.DISCORD_WEBHOOK_URL ? "konfiguriert" : "NICHT konfiguriert (Reports werden übersprungen)"}`);
  await recordEvent({ type: "worker_started", category: "system", module: "Worker", actor: SYSTEM_ACTOR, source: "SYSTEM", summary: tt("Worker gestartet"), report: false });
  const timers = [
    every(30_000, "Heartbeat", beat),
    every(5_000, tt("Webhook-Queue"), async () => { while (!stopping && (await processWebhookQueue(10)).sent === 10); }),
    every(60_000, tt("Erinnerungen"), sendReminders),
    every(60_000, tt("Ticket-Termine"), ticketEventPings),
    every(15_000, tt("Ticket-Archiv"), autoArchiveTickets),
    every(60 * 60_000, tt("Aufbewahrung"), retention),
  ];
  if (!process.env.TENANT_GUILD) {
    timers.push(every(60_000, tt("Statusseite"), () => recordStatusChecks()));
    timers.push(every(24 * 60 * 60_000, tt("Status-Verlauf"), () => cleanupStatusHistory()));
  }
  const stop = async (sig: string) => {
    stopping = true;
    console.log(`[worker] ${sig} – beende …`);
    timers.forEach(clearInterval);
    await db.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", () => void stop("SIGINT"));
  process.on("SIGTERM", () => void stop("SIGTERM"));
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("worker/index.ts") || process.argv[1]?.endsWith("worker")) {
  main().catch(async (e) => {
    console.error("[worker] Start fehlgeschlagen:", e);
    process.exit(1);
  });
}
