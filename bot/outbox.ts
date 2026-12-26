import type { DiscordOutbox, Prisma, TicketStatus } from "@/generated/prisma/client";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { recordError } from "@/lib/server/events";
import { backoffMs } from "@/lib/server/reporting";
import { reloadSettings } from "./context";
import * as tickets from "./tickets";
import * as apps from "./applications";
import * as sync from "./sync";
import { reloadModuleState } from "./modules/state";
import * as rr from "./modules/reaction-roles";
import { sendEmbed } from "./modules/embeds";
import * as polls from "./modules/polls";
import * as suggestions from "./modules/suggestions";
import * as reviews from "./modules/reviews";
import * as applicationsPanel from "./modules/applications-panel";
import { syncCommands } from "./modules/custom-commands";
import * as moderation from "./modules/moderation";
import * as captcha from "./modules/captcha";
import * as antiRaid from "./modules/anti-raid";
import * as social from "./modules/social";
import * as stats from "./modules/stats";
import { textChannel } from "./modules/common";
import { publishModule } from "./modules/publish";

/**
 * Outbox-Konsument (Web → Discord).
 * Aufträge werden atomar reserviert (lockedUntil), damit auch mehrere Bot-Instanzen nichts doppelt ausführen.
 * Fehler → exponentielles Backoff, nach MAX_ATTEMPTS Status DEAD (im Dashboard erneut anstoßbar).
 */
const MAX_ATTEMPTS = 6;
type P = Record<string, unknown>;

const HANDLERS: Record<string, (p: P) => Promise<string | void>> = {
  "ticket.create_channel": async (p) => { await tickets.ensureTicketChannel(String(p.ticketId)); return t("Kanal bereit"); },
  "ticket.message": async (p) => {
    try { return await tickets.deliverWebMessage(String(p.messageId)); } catch (e) { await tickets.markSyncFailed(String(p.messageId), e instanceof Error ? e.message : String(e)); throw e; }
  },
  "ticket.status": async (p) => { await tickets.applyStatusInDiscord(String(p.ticketId), p.status as TicketStatus, String(p.actor ?? "Dashboard"), (p.reason as string | null) ?? null); },
  "ticket.assigned": async (p) => { await tickets.announceAssignment(String(p.ticketId), String(p.assignee), !!p.claim); },
  "ticket.rename": async (p) => (await tickets.renameTicketInDiscord(String(p.ticketId), String(p.by ?? "Team"))) ?? undefined,
  "ticket.escalated": async (p) => (await tickets.escalateInDiscord({ ticketId: String(p.ticketId), level: Number(p.level), name: String(p.name), roleIds: Array.isArray(p.roleIds) ? p.roleIds.map(String) : [], by: String(p.by ?? "Team"), note: p.note ? String(p.note) : null })) ?? undefined,
  "ticket.role_access": async (p) => (await tickets.setTicketRoleAccess(String(p.ticketId), String(p.roleId), p.mode === "add" ? "add" : "remove")) ?? undefined,
  "ticket.participant": async (p) => { await tickets.updateParticipant(String(p.ticketId), String(p.discordId), p.mode === "remove" ? "remove" : "add"); },
  "ticket.transcript": async (p) => { await tickets.postTranscriptRequest(String(p.ticketId), String(p.requestedBy ?? "Dashboard")); },
  "ticket.event_ping": async (p) => tickets.pingTicketEvent(p as never),
  "ticket.event_request": async (p) => tickets.requestEventRsvp(String(p.eventId)),
  "ticket.delete_channel": async (p) => { await tickets.deleteChannel(String(p.channelId)); },
  "application.created": async (p) => apps.postApplication(String(p.applicationId)),
  "application.status": async (p) => apps.onStatusChanged(p as never),
  "application.delete_message": async (p) => { await apps.deleteApplicationMessage(String(p.channelId), String(p.messageId)); },
  "event.notify": async (p) => sync.notifyEvent(p as never),
  "event.reminder": async (p) => sync.notifyEvent({ ...(p as object), kind: "reminder" } as never),
  "task.assigned": async (p) => sync.notifyTaskAssigned(String(p.taskId)),
  "announcement.post": async (p) => sync.postAnnouncement(String(p.announcementId)),
  "role.sync": async (p) => sync.syncMemberRole(p as never),
  "role.sync_all": async (p) => sync.syncAllRoles(String(p.requestedBy ?? "Dashboard")),
  "guild.refresh": async () => sync.refreshGuildCache(),
  "settings.reload": async () => { await reloadSettings(); return t("neu geladen"); },
  "panel.publish": async () => { await tickets.publishPanel(); return t("veröffentlicht"); },
  "panel.refresh": async () => { tickets.schedulePanelRefresh(0); return "eingeplant"; },
  "module.publish": async (p) => publishModule(String(p.key)),
  "modules.reload": async () => { await reloadModuleState(); await syncCommands(); return t("Module neu geladen"); },
  "commands.sync": async () => syncCommands(),
  "mod.action": async (p) => {
    const c = await moderation.perform({
      targetId: String(p.targetId), type: p.type as moderation.ModRequest["type"], reason: String(p.reason), durationMin: Number(p.durationMin ?? 60),
      moderator: { id: (p.moderatorId as string | null) ?? null, tag: String(p.moderatorTag ?? "Dashboard") }, source: "WEB",
    });
    return t("Fall #{0}", c.number);
  },
  "captcha.publish": async () => captcha.publish(),
  "antiraid.unlock": async () => antiRaid.unlock(true),
  "social.check": async (p) => social.check({ feedId: p.feedId ? String(p.feedId) : undefined, force: true }),
  "stats.refresh": async () => { await stats.tick(true); return "aktualisiert"; },
  "poll.publish": async (p) => polls.publish(String(p.pollId)),
  "poll.render": async (p) => polls.publish(String(p.pollId)),
  "suggestion.render": async (p) => suggestions.afterDecision(String(p.suggestionId), p.notify === true),
  "suggestion.delete": async (p) => suggestions.removeMessage(p as never),
  "applications.panel": async () => applicationsPanel.refreshPanel(),
  "review.panel": async (p) => reviews.publishPanel(p.moveToBottom === true),
  "review.render": async (p) => reviews.render(String(p.reviewId)),
  "review.delete": async (p) => reviews.removeMessage(p as never),
  "rr.publish": async (p) => rr.publish(String(p.panelId)),
  "embed.send": async (p) => sendEmbed(String(p.embedId)),
  "message.delete": async (p) => {
    const ch = await textChannel(String(p.channelId));
    await ch?.messages.delete(String(p.messageId)).catch(() => undefined);
    return t("gelöscht");
  },
};

async function claim(limit: number): Promise<DiscordOutbox[]> {
  const now = new Date();
  const candidates = await db.discordOutbox.findMany({
    where: { status: { in: ["PENDING", "FAILED"] }, nextAttemptAt: { lte: now }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  const claimed: DiscordOutbox[] = [];
  for (const c of candidates) {
    const r = await db.discordOutbox.updateMany({
      where: { id: c.id, status: c.status, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
      data: { status: "PROCESSING", lockedUntil: new Date(Date.now() + 60_000), attempts: { increment: 1 } },
    });
    if (r.count) claimed.push({ ...c, attempts: c.attempts + 1 });
  }
  return claimed;
}

export async function processOutbox(limit = 10) {
  const jobs = await claim(limit);
  for (const job of jobs) {
    const handler = HANDLERS[job.type];
    try {
      if (!handler) throw new Error(t("Unbekannter Auftragstyp: {0}", job.type));
      const result = await handler((job.payload ?? {}) as P);
      await db.discordOutbox.update({ where: { id: job.id }, data: { status: "SENT", processedAt: new Date(), lockedUntil: null, lastError: null, result: (result ?? "ok") as Prisma.InputJsonValue } });
    } catch (e) {
      const msg = (e instanceof Error ? e.message : String(e)).slice(0, 500);
      const dead = job.attempts >= MAX_ATTEMPTS || !handler;
      await db.discordOutbox.update({ where: { id: job.id }, data: { status: dead ? "DEAD" : "FAILED", lastError: msg, lockedUntil: null, nextAttemptAt: new Date(Date.now() + backoffMs(job.attempts)) } });
      if (dead) await recordError("bot", e, `Discord-Auftrag ${job.type} endgültig fehlgeschlagen`);
    }
  }
  return jobs.length;
}
