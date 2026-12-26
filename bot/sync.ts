import { ChannelType, EmbedBuilder } from "discord.js";
import { t as tt } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { recordError, recordEvent, SYSTEM_ACTOR } from "@/lib/server/events";
import { LABELS, displayName, fmtDateTime } from "@/lib/format";
import { COLORS, appUrl, ctx, getGuild, settings } from "./context";

const ts = (d: Date) => `<t:${Math.floor(d.getTime() / 1000)}:f>`;
const BOT_VERSION = process.env.npm_package_version ?? "0.1.0";

export async function heartbeat(online = true, lastError?: string | null) {
  const c = ctx.client;
  await db.botStatus.upsert({
    where: { id: "bot" },
    create: { id: "bot", online, botTag: c?.user?.tag ?? null, version: BOT_VERSION, startedAt: new Date(), lastHeartbeat: new Date(), ping: c?.ws.ping ?? null, guildCount: c?.guilds.cache.size ?? 0 },
    update: { online, botTag: c?.user?.tag ?? null, lastHeartbeat: online ? new Date() : undefined, ping: c && c.ws.ping >= 0 ? c.ws.ping : null, guildCount: c?.guilds.cache.size ?? 0, ...(lastError !== undefined ? { lastError } : {}) },
  });
}

const CHANNEL_TYPE: Partial<Record<ChannelType, string>> = {
  [ChannelType.GuildText]: "text", [ChannelType.GuildCategory]: "category", [ChannelType.GuildVoice]: "voice",
  [ChannelType.GuildForum]: "forum", [ChannelType.GuildAnnouncement]: "announcement",
};

/** Kanäle und Rollen für die Auswahlfelder im Dashboard zwischenspeichern. */
export async function refreshGuildCache() {
  const guild = await getGuild();
  if (!guild) return tt("kein Server");
  const [channels, roles] = await Promise.all([guild.channels.fetch(), guild.roles.fetch()]);
  const data = {
    name: guild.name, iconUrl: guild.iconURL({ size: 64 }), memberCount: guild.memberCount,
    channels: [...channels.values()].filter((c) => !!c).sort((a, b) => a!.rawPosition - b!.rawPosition).map((c) => ({ id: c!.id, name: c!.name, type: CHANNEL_TYPE[c!.type] ?? "other", parentId: c!.parentId })),
    roles: [...roles.values()].map((r) => ({ id: r.id, name: r.name, color: r.hexColor === "#000000" ? "#99aab5" : r.hexColor, position: r.position, managed: r.managed })),
  };
  await db.discordGuild.upsert({ where: { id: guild.id }, create: { id: guild.id, ...data }, update: data });
  return tt("{0} Kanäle, {1} Rollen", data.channels.length, data.roles.length);
}

async function send(channelId: string | null | undefined, payload: Parameters<import("discord.js").SendableChannels["send"]>[0]) {
  if (!channelId) return false;
  const ch = await ctx.client!.channels.fetch(channelId).catch(() => null);
  if (!ch?.isSendable()) throw new Error(tt("Kanal {0} nicht erreichbar", channelId));
  await ch.send(payload);
  return true;
}

export async function notifyEvent(p: { eventId?: string; kind: "created" | "updated" | "deleted" | "reminder"; title?: string; startAt?: string; occurrence?: string }) {
  const s = settings();
  if (!s.notifyEvents || !s.calendarChannelId) return "deaktiviert";
  if (p.kind === "deleted") {
    await send(s.calendarChannelId, { embeds: [new EmbedBuilder().setTitle(tt("❌ Termin abgesagt: {0}", p.title).slice(0, 256)).setDescription(p.startAt ? ts(new Date(p.startAt)) : null).setColor(COLORS.danger)] });
    return "gesendet";
  }
  const ev = await db.calendarEvent.findUnique({ where: { id: p.eventId }, include: { participants: { include: { user: true } } } });
  if (!ev || ev.visibility !== "TEAM") return tt("nicht öffentlich");
  const start = p.occurrence ? new Date(p.occurrence) : ev.startAt;
  const mentions = ev.participants.map((x) => x.user.discordId).filter((x): x is string => !!x);
  const head = { created: tt("📅 Neuer Termin"), updated: tt("✏️ Termin geändert"), reminder: tt("⏰ Erinnerung") }[p.kind];
  const embed = new EmbedBuilder().setTitle(`${head}: ${ev.title}`.slice(0, 256)).setColor(p.kind === "reminder" ? COLORS.warning : COLORS.brand).setURL(`${appUrl()}/calendar`)
    .addFields(
      { name: tt("Beginn"), value: `${ts(start)} (<t:${Math.floor(start.getTime() / 1000)}:R>)`, inline: true },
      { name: tt("Art"), value: LABELS.eventCategory[ev.category], inline: true },
      ...(ev.location ? [{ name: tt("Ort"), value: ev.location.slice(0, 200), inline: true }] : []),
    );
  if (ev.description) embed.setDescription(ev.description.slice(0, 1500));
  await send(s.calendarChannelId, { content: mentions.length ? mentions.map((m) => `<@${m}>`).join(" ") : undefined, embeds: [embed], allowedMentions: { users: mentions } });
  return "gesendet";
}

export async function notifyTaskAssigned(taskId: string) {
  const s = settings();
  if (!s.notifyTasks) return "deaktiviert";
  const t = await db.task.findUnique({ where: { id: taskId }, include: { assignee: true, creator: true } });
  if (!t?.assignee?.discordId) return tt("kein verknüpftes Konto");
  const user = await ctx.client!.users.fetch(t.assignee.discordId).catch(() => null);
  if (!user) return tt("Nutzer nicht gefunden");
  await user.send({
    embeds: [new EmbedBuilder().setTitle(tt("✅ Neue Aufgabe: {0}", t.title).slice(0, 256)).setURL(`${appUrl()}/tasks?task=${t.id}`).setColor(COLORS.brand)
      .addFields({ name: tt("Priorität"), value: LABELS.priority[t.priority], inline: true }, { name: tt("Fällig"), value: t.dueAt ? ts(t.dueAt) : "—", inline: true }, { name: tt("Von"), value: displayName(t.creator), inline: true })],
  }).catch(() => { throw new Error(tt("DM nicht möglich (Nutzer hat DMs deaktiviert)")); });
  return "gesendet";
}

export async function postAnnouncement(announcementId: string) {
  const s = settings();
  if (!s.notifyAnnouncements || !s.announcementChannelId) return "deaktiviert";
  const a = await db.announcement.findUnique({ where: { id: announcementId }, include: { author: true } });
  if (!a) return tt("nicht gefunden");
  const color = a.priority === "CRITICAL" ? COLORS.danger : a.priority === "IMPORTANT" ? COLORS.warning : COLORS.brand;
  await send(s.announcementChannelId, {
    embeds: [new EmbedBuilder().setTitle(`📢 ${a.title}`.slice(0, 256)).setDescription(a.content.slice(0, 4000)).setColor(color).setFooter({ text: `${displayName(a.author)} · ${fmtDateTime(a.publishedAt)}` })],
  });
  return "gesendet";
}

/** Rollenwechsel im Team-Dashboard → Discord-Rollen anpassen (nur wenn Rollen-Sync aktiv). */
export async function syncMemberRole(p: { discordUserId: string; removeRoleId: string | null; addRoleId: string | null }) {
  if (!settings().roleSyncEnabled) return tt("Sync deaktiviert");
  const guild = await getGuild();
  const member = await guild?.members.fetch(p.discordUserId).catch(() => null);
  if (!member) return tt("Mitglied nicht auf dem Server");
  if (p.removeRoleId && p.removeRoleId !== p.addRoleId && member.roles.cache.has(p.removeRoleId)) await member.roles.remove(p.removeRoleId, tt("QwickDesk Rollen-Sync"));
  if (p.addRoleId && !member.roles.cache.has(p.addRoleId)) await member.roles.add(p.addRoleId, tt("QwickDesk Rollen-Sync"));
  return "synchronisiert";
}

export async function syncAllRoles(requestedBy: string) {
  if (!settings().roleSyncEnabled) return tt("Sync deaktiviert");
  const guild = await getGuild();
  if (!guild) return tt("kein Server");
  const roles = await db.role.findMany({ where: { discordRoleId: { not: null } } });
  const mapped = new Set(roles.map((r) => r.discordRoleId!));
  const users = await db.user.findMany({ where: { discordId: { not: null } }, include: { role: true } });
  let changed = 0;
  let missing = 0;
  for (const u of users) {
    const member = await guild.members.fetch(u.discordId!).catch(() => null);
    if (!member) { missing++; continue; }
    const target = u.status === "ACTIVE" ? u.role.discordRoleId : null;
    for (const r of member.roles.cache.keys()) {
      if (mapped.has(r) && r !== target) { await member.roles.remove(r, tt("QwickDesk Rollen-Sync")).catch(() => undefined); changed++; }
    }
    if (target && !member.roles.cache.has(target)) { await member.roles.add(target, tt("QwickDesk Rollen-Sync")).catch(() => undefined); changed++; }
  }
  await recordEvent({ type: "role_sync_completed", category: "roles", module: "Discord", actor: SYSTEM_ACTOR, source: "DISCORD", severity: "SUCCESS", summary: tt("Rollen-Synchronisation abgeschlossen ({0} Änderungen, {1} nicht auf dem Server)", changed, missing), fields: [{ name: tt("Angestoßen von"), value: requestedBy }] });
  return tt("{0} Änderungen", changed);
}

export async function botLog(text: string) {
  const id = ctx.settings?.logChannelId;
  if (!id) return;
  await send(id, { embeds: [new EmbedBuilder().setDescription(text.slice(0, 4000)).setColor(COLORS.neutral).setTimestamp()] }).catch((e) => recordError("bot", e, "Bot-Log"));
}
