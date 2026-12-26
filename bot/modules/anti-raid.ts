import { ChannelType, EmbedBuilder, PermissionFlagsBits, type GuildMember, type Message } from "discord.js";
import { t as tt } from "@/lib/i18n";
import { recordError, recordEvent, SYSTEM_ACTOR } from "@/lib/server/events";
import { getGuild } from "../context";
import { isGuildAdmin, memberHasRole } from "../perms";
import { textChannel } from "./common";
import { perform, isModerator } from "./moderation";
import { cfg, enabled, getBotState, setBotState } from "./state";

const joins: { id: string; at: number }[] = [];
let raidUntil = 0;
const msgLog = new Map<string, number[]>();

type Lock = { until: number; channels: { id: string; allow: boolean | null }[] };

async function alert(title: string, text: string, color = 0xf0525f) {
  const c = cfg("antiRaid");
  const ch = await textChannel(c.alertChannelId);
  if (!ch) return;
  await ch.send({ content: c.alertRoleId ? `<@&${c.alertRoleId}>` : undefined, embeds: [new EmbedBuilder().setColor(color).setTitle(title).setDescription(text).setTimestamp()], allowedMentions: { roles: c.alertRoleId ? [c.alertRoleId] : [] } });
}

const exempt = async (m: GuildMember) => isGuildAdmin(m) || memberHasRole(m, cfg("antiRaid").exemptRoleIds) || (await isModerator(m));

export async function onMemberJoin(m: GuildMember) {
  if (!enabled("antiRaid") || m.user.bot) return false;
  const c = cfg("antiRaid");
  const now = Date.now();

  if (c.accountAge.enabled) {
    const days = (now - m.user.createdTimestamp) / 86_400_000;
    if (days < c.accountAge.minDays) {
      await alert(tt("🆕 Sehr neues Konto"), tt("<@{0}> ({1}) – Konto ist {2} Tage alt (Minimum {3}).", m.id, m.user.username, days.toFixed(1), c.accountAge.minDays), 0xf5a524);
      if (c.accountAge.action === "KICK" && m.kickable) {
        await m.send(tt("Dein Konto ist zu neu, um **{0}** beizutreten. Bitte versuche es in ein paar Tagen erneut.", m.guild.name)).catch(() => undefined);
        await m.kick(tt("Anti-Raid: Konto jünger als {0} Tage", c.accountAge.minDays));
        return true;
      }
    }
  }

  if (!c.raid.enabled) return false;
  if (now < raidUntil) {
    if (c.raid.action !== "ALERT" && m.kickable) { await m.kick(tt("Anti-Raid: Beitritt während eines Raids")); return true; }
    return false;
  }
  joins.push({ id: m.id, at: now });
  while (joins.length && joins[0].at < now - c.raid.windowSec * 1000) joins.shift();
  if (joins.length < c.raid.joins) return false;

  raidUntil = now + Math.max(c.raid.lockdownMinutes, 5) * 60_000;
  const suspects = joins.splice(0).map((j) => j.id);
  await recordEvent({ type: "raid_detected", category: "security", module: "Anti-Raid", actor: SYSTEM_ACTOR, source: "DISCORD", severity: "SECURITY", summary: tt("Raid erkannt: {0} Beitritte in {1} s", suspects.length, c.raid.windowSec) });
  await alert(tt("🚨 Raid erkannt"), tt("{0} Beitritte in {1} Sekunden.\nReaktion: **{2}**", suspects.length, c.raid.windowSec, { ALERT: tt("nur Alarm"), KICK: tt("neue Mitglieder werden gekickt"), LOCKDOWN: tt("Lockdown für {0} Min.", c.raid.lockdownMinutes) }[c.raid.action]));
  if (c.raid.action !== "ALERT") {
    for (const id of suspects) {
      const mm = await m.guild.members.fetch(id).catch(() => null);
      if (mm?.kickable) await mm.kick(tt("Anti-Raid: Raid-Welle")).catch(() => undefined);
    }
  }
  if (c.raid.action === "LOCKDOWN") await lockdown(c.raid.lockdownMinutes).catch((e) => recordError("bot", e, "Lockdown"));
  return c.raid.action !== "ALERT";
}

async function lockdown(minutes: number) {
  const g = await getGuild();
  if (!g) return;
  const c = cfg("antiRaid");
  const everyone = g.roles.everyone;
  const targets = c.raid.lockdownChannelIds.length
    ? c.raid.lockdownChannelIds.map((id) => g.channels.cache.get(id)).filter((x) => !!x)
    : [...g.channels.cache.values()].filter((ch) => ch.type === ChannelType.GuildText && ch.permissionsFor(everyone)?.has(PermissionFlagsBits.SendMessages));
  const existing = await getBotState<Lock | null>("lockdown", null);
  const saved: Lock["channels"] = existing?.channels ?? [];
  for (const ch of targets) {
    if (!("permissionOverwrites" in ch) || saved.some((s) => s.id === ch.id)) continue;
    const ow = ch.permissionOverwrites.cache.get(everyone.id);
    saved.push({ id: ch.id, allow: ow?.allow.has(PermissionFlagsBits.SendMessages) ? true : ow?.deny.has(PermissionFlagsBits.SendMessages) ? false : null });
    await ch.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason: tt("Anti-Raid: Lockdown") }).catch(() => undefined);
  }
  await setBotState("lockdown", { until: Date.now() + minutes * 60_000, channels: saved } satisfies Lock);
}

/** Hebt den Lockdown auf – bei force sofort, sonst nur wenn abgelaufen (minütlich geprüft). */
export async function unlock(force = false) {
  const lock = await getBotState<Lock | null>("lockdown", null);
  if (!lock || (!force && lock.until > Date.now())) return tt("kein Lockdown aktiv");
  const g = await getGuild();
  if (!g) return tt("Server nicht verfügbar");
  for (const s of lock.channels) {
    const ch = g.channels.cache.get(s.id);
    if (ch && "permissionOverwrites" in ch) await ch.permissionOverwrites.edit(g.roles.everyone, { SendMessages: s.allow }, { reason: tt("Anti-Raid: Lockdown beendet") }).catch(() => undefined);
  }
  await setBotState("lockdown", null);
  raidUntil = 0;
  await alert(tt("✅ Lockdown beendet"), tt("{0} Kanäle sind wieder freigegeben.", lock.channels.length), 0x2fc77a);
  return "aufgehoben";
}

/** Spam- und Mention-Schutz. true = Nachricht wurde behandelt. */
export async function onMessage(m: Message<true>) {
  if (!enabled("antiRaid") || !m.member || m.author.bot) return false;
  const c = cfg("antiRaid");
  if (c.mentions.enabled) {
    const count = m.mentions.users.size + m.mentions.roles.size + (m.mentions.everyone ? 5 : 0);
    if (count >= c.mentions.max && !(await exempt(m.member))) {
      await m.delete().catch(() => undefined);
      await perform({ targetId: m.author.id, type: "TIMEOUT", durationMin: c.mentions.timeoutMin, reason: tt("Anti-Raid: Massen-Erwähnung ({0})", count), moderator: { id: null, tag: tt("Anti-Raid") }, source: "SYSTEM" }).catch((e) => recordError("bot", e, "Mention-Schutz"));
      return true;
    }
  }
  if (c.spam.enabled) {
    const now = Date.now();
    const list = (msgLog.get(m.author.id) ?? []).filter((t) => t > now - c.spam.windowSec * 1000);
    list.push(now);
    msgLog.set(m.author.id, list);
    if (list.length >= c.spam.messages && !(await exempt(m.member))) {
      msgLog.delete(m.author.id);
      const recent = await m.channel.messages.fetch({ limit: 30 }).catch(() => null);
      const own = recent ? [...recent.values()].filter((x) => x.author.id === m.author.id && x.createdTimestamp > now - 60_000) : [];
      if (own.length && "bulkDelete" in m.channel) await m.channel.bulkDelete(own, true).catch(() => undefined);
      await perform({ targetId: m.author.id, type: "TIMEOUT", durationMin: c.spam.timeoutMin, reason: tt("Anti-Raid: Spam ({0} Nachrichten in {1} s)", list.length, c.spam.windowSec), moderator: { id: null, tag: tt("Anti-Raid") }, source: "SYSTEM" }).catch((e) => recordError("bot", e, "Spam-Schutz"));
      return true;
    }
  }
  return false;
}

/** Speicher für Spam-Zähler begrenzen */
export function sweep() {
  const limit = Date.now() - 120_000;
  for (const [k, v] of msgLog) if (!v.some((t) => t > limit)) msgLog.delete(k);
}
