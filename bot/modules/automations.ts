import { EmbedBuilder, type Message } from "discord.js";
import { fillTemplate } from "@/lib/bot/modules";
import { recordError } from "@/lib/server/events";
import { getGuild } from "../context";
import { hex, textChannel } from "./common";
import { cfg, enabled, getBotState, setBotState } from "./state";

const cooldown = new Map<string, number>();

export async function onMessage(m: Message<true>) {
  if (!enabled("automations") || m.author.bot) return false;
  const text = m.content.trim().toLowerCase();
  if (!text) return false;
  for (const r of cfg("automations").autoResponders) {
    if (!r.enabled || (r.channelIds.length && !r.channelIds.includes(m.channelId))) continue;
    const t = r.trigger.trim().toLowerCase();
    const hit = r.match === "exact" ? text === t : r.match === "startsWith" ? text.startsWith(t) : text.includes(t);
    if (!hit) continue;
    const key = `${r.id}:${m.channelId}`;
    if ((cooldown.get(key) ?? 0) > Date.now()) return false;
    cooldown.set(key, Date.now() + 60_000);
    const out = fillTemplate(r.response, { user: `<@${m.author.id}>`, channel: `<#${m.channelId}>`, server: m.guild.name });
    await (r.reply ? m.reply({ content: out, allowedMentions: { repliedUser: false, users: [m.author.id] } }) : m.channel.send({ content: out, allowedMentions: { users: [m.author.id] } }));
    return true;
  }
  return false;
}

function nowIn(tz: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", year: "numeric", month: "2-digit", day: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  return { weekday: wd, time: `${parts.hour}:${parts.minute}`, stamp: `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}` };
}

/** Geplante Nachrichten (läuft jede Minute). */
export async function tick() {
  if (!enabled("automations")) return;
  const c = cfg("automations");
  let now: ReturnType<typeof nowIn>;
  try { now = nowIn(c.timezone); } catch { now = nowIn("Europe/Berlin"); }
  const last = await getBotState<Record<string, string | number>>("scheduled", {});
  let changed = false;
  const g = await getGuild();
  for (const s of c.scheduled) {
    if (!s.enabled) continue;
    const sc = s.schedule;
    let due = false;
    if (sc.type === "interval") due = Date.now() - Number(last[s.id] ?? 0) >= sc.everyHours * 3_600_000;
    else due = sc.time === now.time && (sc.type === "daily" || sc.weekday === now.weekday) && last[s.id] !== now.stamp;
    if (!due) continue;
    last[s.id] = sc.type === "interval" ? Date.now() : now.stamp;
    changed = true;
    const ch = await textChannel(s.channelId);
    if (!ch) continue;
    const text = fillTemplate(s.message, { server: g?.name ?? "" });
    await ch.send(s.embed ? { embeds: [new EmbedBuilder().setColor(hex(s.color)).setDescription(text)] } : { content: text }).catch((e) => recordError("bot", e, "Geplante Nachricht"));
  }
  if (changed) await setBotState("scheduled", last);
}
