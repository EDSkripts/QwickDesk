import { db } from "@/lib/server/db";
import { fillTemplate } from "@/lib/bot/modules";
import { recordError } from "@/lib/server/events";
import { getGuild } from "../context";
import { cfg, enabled } from "./state";

let lastRun = 0;
const lastName = new Map<string, string>();

/** Läuft minütlich, benennt aber nur alle intervalMin Minuten (Discord-Limit: 2 Umbenennungen / 10 min) und nur bei Änderung um. */
export async function tick(force = false) {
  if (!enabled("statsChannels")) return;
  const c = cfg("statsChannels");
  if (!force && Date.now() - lastRun < c.intervalMin * 60_000) return;
  lastRun = Date.now();
  const g = await getGuild();
  if (!g || !c.channels.length) return;
  const bots = g.members.cache.filter((m) => m.user.bot).size;
  const [openTickets, team] = await Promise.all([
    db.ticket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
    db.user.count({ where: { status: "ACTIVE" } }),
  ]);
  const n = (x: number) => x.toLocaleString("de-DE");
  const vars = {
    members: n(g.memberCount), humans: n(Math.max(0, g.memberCount - bots)), bots: n(bots), boosts: n(g.premiumSubscriptionCount ?? 0),
    channels: n(g.channels.cache.size), roles: n(g.roles.cache.size - 1), openTickets: n(openTickets), team: n(team),
  };
  for (const s of c.channels) {
    const ch = g.channels.cache.get(s.channelId);
    if (!ch || !("setName" in ch)) continue;
    const name = fillTemplate(s.template, vars).slice(0, 100);
    if (ch.name === name || lastName.get(ch.id) === name) continue;
    await ch.setName(name, "Statistik-Kanal").then(() => lastName.set(ch.id, name)).catch((e) => recordError("bot", e, `Statistik-Kanal ${ch.id}`));
  }
}
