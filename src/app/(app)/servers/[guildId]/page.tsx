import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { botAvatarUrl, guildIconUrl, inviteUrl, managedGuild } from "@/lib/server/guilds";
import { Pill } from "@/components/common/page";
import { CustomBotPanel } from "./custom-bot";

export const metadata: Metadata = { title: "Server-Einstellungen" };

export default async function ServerSettingsPage({ params }: PageProps<"/servers/[guildId]">) {
  const { guildId } = await params;
  const user = await requireUser();
  const g = await managedGuild(user.id, guildId);
  if (!g) notFound();
  const [present, bot] = await Promise.all([
    db.guild.findFirst({ where: { id: guildId, leftAt: null }, select: { memberCount: true } }),
    db.customBot.findUnique({ where: { guildId } }),
  ]);
  const clientId = process.env.DISCORD_CLIENT_ID;
  const icon = guildIconUrl(guildId, g.iconHash, 256);

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/servers" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Meine Server</Link>
      <div className="mb-6 flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {icon ? <img src={icon} alt="" className="size-16 rounded-2xl" /> : <div className="size-16 rounded-2xl bg-white/[0.06]" />}
        <div className="min-w-0">
          <p className="nx-kicker mb-1">Server-Einstellungen</p>
          <h1 className="truncate text-2xl font-semibold tracking-[-0.03em]">{g.name}</h1>
        </div>
      </div>
      <div className="mb-6 flex flex-wrap gap-2">
        {present ? <Pill tone="success" dot>Master Bot ist auf dem Server · {present.memberCount} Mitglieder</Pill> : <Pill>Master Bot ist nicht auf dem Server</Pill>}
      </div>

      <CustomBotPanel
        guildId={guildId}
        masterInvite={clientId ? inviteUrl(clientId, guildId) : null}
        bot={bot ? {
          name: bot.name,
          avatar: botAvatarUrl(bot.botUserId, bot.avatarHash, 256),
          applicationId: bot.applicationId,
          status: bot.status,
          lastError: bot.lastError,
          invite: inviteUrl(bot.applicationId, guildId),
        } : null}
      />

      <p className="mt-6 text-xs text-muted-foreground">
        Module, Tickets und alle weiteren Einstellungen pro Server folgen im nächsten Umbauschritt.
      </p>
    </div>
  );
}
