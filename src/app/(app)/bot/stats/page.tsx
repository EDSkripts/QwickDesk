import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { StatsEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Statistik-Kanäle"); } };

type Values = Record<string, number | string | Record<string, number>> & { roleCounts?: Record<string, number>; at?: string };

export default async function StatsPage() {
  const [m, { channels, roles, guild }, openTickets, team, state] = await Promise.all([
    loadModule("statsChannels"),
    loadGuildCache(),
    db.ticket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
    db.user.count({ where: { status: "ACTIVE" } }),
    db.setting.findUnique({ where: { key: "botstate:stats.values" } }),
  ]);
  // Letzte Werte vom Bot; ohne diese eine grobe Vorschau aus dem Dashboard-Zwischenspeicher
  const live = (state?.value ?? null) as Values | null;
  const text = channels.filter((c) => c.type === "text" || c.type === "announcement" || c.type === "forum").length;
  const voice = channels.filter((c) => c.type === "voice").length;
  const fallback = {
    members: guild?.memberCount ?? 0, humans: guild?.memberCount ?? 0, bots: 0, online: 0, onlinePeak: 0, boosts: 0,
    textChannels: text, voiceChannels: voice, channels: text + voice, roles: roles.length, openTickets, team,
  };
  const sample: Record<string, number> = { ...fallback };
  if (live) for (const k of Object.keys(fallback)) if (typeof live[k] === "number") sample[k] = live[k] as number;
  sample.openTickets = openTickets;
  sample.team = team;
  return (
    <>
      <ModuleHeader moduleKey="statsChannels" enabled={m.enabled} />
      <StatsEditor initial={m.config} channels={channels} roles={roles} sample={sample} roleCounts={live?.roleCounts ?? {}} liveAt={typeof live?.at === "string" ? live.at : null} />
    </>
  );
}
