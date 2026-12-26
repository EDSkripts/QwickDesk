import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { mainDb } from "@/lib/server/db";
import { isPlatformAdmin } from "@/lib/server/features";
import { guildIconUrl } from "@/lib/discord-guilds";
import { parseGuildFeatures } from "@/lib/platform-features";
import { PageHeader } from "@/components/common/page";
import { ServersOverview, type ServerRow } from "./servers-client";

export const metadata: Metadata = { get title() { return t("Serverübersicht"); } };

export default async function PlatformServersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  // Nur QwickDesk-Team (Team-Anmeldung) – für alle anderen gibt es diese Seite nicht
  if (!(await isPlatformAdmin(user.id))) notFound();
  const { q } = await searchParams;

  const guilds = await mainDb.guild.findMany({ orderBy: [{ leftAt: "asc" }, { joinedAt: "desc" }] });
  const ids = guilds.map((g) => g.id);
  const [managers, bots] = await Promise.all([
    mainDb.userGuild.findMany({
      where: { guildId: { in: ids }, canManage: true },
      select: { guildId: true, isOwner: true, user: { select: { username: true, discordName: true } } },
    }),
    mainDb.customBot.findMany({ where: { guildId: { in: ids } }, select: { guildId: true, name: true, status: true } }),
  ]);

  const rows: ServerRow[] = guilds.map((g) => {
    const ms = managers.filter((m) => m.guildId === g.id);
    const owner = ms.find((m) => m.isOwner);
    const bot = bots.find((b) => b.guildId === g.id);
    return {
      id: g.id,
      name: g.name,
      icon: guildIconUrl(g.id, g.iconHash, 128),
      members: g.memberCount,
      joinedAt: g.joinedAt.toISOString(),
      botPresent: !g.leftAt,
      tenant: g.tenantReadyAt ? "ready" : g.tenantError ? "error" : g.tenantRequestedAt ? "pending" : "none",
      owner: owner ? owner.user.discordName ?? owner.user.username : null,
      managers: ms.length,
      customBot: bot ? { name: bot.name, status: bot.status } : null,
      features: parseGuildFeatures(g.features),
    };
  });

  return (
    <>
      <PageHeader kicker={t("QwickDesk-Team")} title={t("Serverübersicht")} description={t("Alle Server mit dem QwickDesk-Bot. Hier schaltest du Bereiche und Module pro Server frei – gesperrte Module zeigen dort „In Arbeit“.")} />
      <ServersOverview rows={rows} initialQuery={typeof q === "string" ? q : ""} />
    </>
  );
}
