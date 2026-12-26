import { ChannelType, type Guild } from "discord.js";
import { t, intlLocale } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { fillTemplate } from "@/lib/bot/modules";
import { recordError } from "@/lib/server/events";
import { ctx, getGuild } from "../context";
import { cfg, enabled, getBotState, setBotState } from "./state";

let lastRun = 0;
let lastMemberFetch = 0;
const lastName = new Map<string, string>();

const TEXT = new Set([ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildMedia]);
const VOICE = new Set([ChannelType.GuildVoice, ChannelType.GuildStageVoice]);

/** Mitgliederliste vollständig laden (für Bots/Menschen und Rollenzähler) – höchstens alle 6 Stunden. */
async function ensureMembers(g: Guild) {
  if (g.members.cache.size >= g.memberCount - 2 && Date.now() - lastMemberFetch < 6 * 3_600_000) return;
  if (Date.now() - lastMemberFetch < 10 * 60_000) return; // nach einem Fehlschlag nicht sofort wieder
  lastMemberFetch = Date.now();
  await g.members.fetch({ time: 60_000 }).catch((e) => recordError("bot", e, "Statistik: Mitglieder laden"));
}

/** Online-Zahl über die Server-Zählung von Discord (braucht kein Presence-Intent). */
async function onlineCount(g: Guild) {
  const full = await ctx.client!.guilds.fetch({ guild: g.id, withCounts: true, force: true }).catch(() => null);
  return full?.approximatePresenceCount ?? null;
}

/** Läuft minütlich, benennt aber nur alle intervalMin Minuten (Discord-Limit: 2 Umbenennungen / 10 min) und nur bei Änderung um. */
export async function tick(force = false) {
  if (!enabled("statsChannels")) return;
  const c = cfg("statsChannels");
  if (!force && Date.now() - lastRun < c.intervalMin * 60_000) return;
  lastRun = Date.now();
  const g = await getGuild();
  if (!g || (!c.channels.length && !c.roleCounters.length)) return;

  await ensureMembers(g);
  const bots = g.members.cache.filter((m) => m.user.bot).size;
  const [openTickets, team, online, peakState] = await Promise.all([
    db.ticket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
    db.user.count({ where: { status: "ACTIVE" } }),
    onlineCount(g),
    getBotState<{ value: number; at: string | null }>("stats.onlinePeak", { value: 0, at: null }),
  ]);
  let peak = peakState.value;
  if (online !== null && online > peak) {
    peak = online;
    await setBotState("stats.onlinePeak", { value: peak, at: new Date().toISOString() });
  }
  const chans = [...g.channels.cache.values()];
  const textChannels = chans.filter((x) => TEXT.has(x.type)).length;
  const voiceChannels = chans.filter((x) => VOICE.has(x.type)).length;

  const raw = {
    members: g.memberCount, humans: Math.max(0, g.memberCount - bots), bots, online: online ?? 0, onlinePeak: peak,
    boosts: g.premiumSubscriptionCount ?? 0, textChannels, voiceChannels, channels: textChannels + voiceChannels,
    roles: g.roles.cache.size - 1, openTickets, team,
  };
  const n = (x: number) => x.toLocaleString(intlLocale());
  const vars = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, n(v)]));

  const roleCounts: Record<string, number> = {};
  const jobs: { channelId: string; name: string }[] = c.channels.map((s) => ({ channelId: s.channelId, name: fillTemplate(s.template, vars) }));
  for (const r of c.roleCounters) {
    const role = g.roles.cache.get(r.roleId);
    if (!role) continue;
    roleCounts[r.roleId] = role.members.size;
    jobs.push({ channelId: r.channelId, name: fillTemplate(r.template, { ...vars, role: role.name, count: n(role.members.size) }) });
  }
  // Aktuelle Werte fürs Dashboard (Vorschau)
  await setBotState("stats.values", { ...raw, roleCounts, at: new Date().toISOString() }).catch(() => undefined);

  for (const j of jobs) {
    const ch = g.channels.cache.get(j.channelId);
    if (!ch || !("setName" in ch)) continue;
    const name = j.name.slice(0, 100);
    if (ch.name === name || lastName.get(ch.id) === name) continue;
    await ch.setName(name, t("Statistik-Kanal")).then(() => lastName.set(ch.id, name)).catch((e) => recordError("bot", e, `Statistik-Kanal ${ch.id}`));
  }
}
