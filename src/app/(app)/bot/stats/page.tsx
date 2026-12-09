import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { StatsEditor } from "./editor";

export const metadata: Metadata = { title: "Statistik-Kanäle" };

export default async function StatsPage() {
  const [m, { channels, roles, guild }, openTickets, team] = await Promise.all([
    loadModule("statsChannels"),
    loadGuildCache(),
    db.ticket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS", "WAITING"] } } }),
    db.user.count({ where: { status: "ACTIVE" } }),
  ]);
  const sample = {
    members: guild?.memberCount ?? 0, humans: guild?.memberCount ?? 0, bots: 0, boosts: 0,
    channels: channels.length, roles: roles.length, openTickets, team,
  };
  return (
    <>
      <ModuleHeader moduleKey="statsChannels" enabled={m.enabled} />
      <StatsEditor initial={m.config} channels={channels} sample={sample} />
    </>
  );
}
