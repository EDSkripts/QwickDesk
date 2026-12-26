import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { ExternalLink, Settings2 } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { mainDb as db } from "@/lib/server/db";
import { guildIconUrl, inviteUrl } from "@/lib/server/guilds";
import { PageHeader, Pill } from "@/components/common/page";
import { ManageButton } from "./manage-button";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { get title() { return t("Meine Server"); } };

function Initials({ name }: { name: string }) {
  const s = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase();
  return <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/[0.06] text-sm font-semibold text-muted-foreground">{s}</div>;
}

export default async function ServersPage() {
  const user = await requireUser();
  const mine = await db.userGuild.findMany({ where: { userId: user.id, canManage: true }, orderBy: { name: "asc" } });
  const ids = mine.map((g) => g.guildId);
  const [present, custom] = await Promise.all([
    db.guild.findMany({ where: { id: { in: ids }, leftAt: null }, select: { id: true, memberCount: true } }),
    db.customBot.findMany({ where: { guildId: { in: ids } }, select: { guildId: true, name: true } }),
  ]);
  const presentMap = new Map(present.map((g) => [g.id, g]));
  const customMap = new Map(custom.map((c) => [c.guildId, c]));
  const clientId = process.env.DISCORD_CLIENT_ID;
  const discordLinked = !!user.discordId;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        kicker={t("QwickDesk-Bot")}
        title={t("Meine Server")}
        description={t("Alle Discord-Server, auf denen du „Server verwalten“ oder Administrator bist. Lade den Bot ein oder öffne die Einstellungen.")}
        actions={discordLinked ? <Button asChild variant="outline"><a href="/api/auth/discord?mode=link">{t("Liste aktualisieren")}</a></Button> : null}
      />

      {!discordLinked ? (
        <div className="nx-card p-8 text-center">
          <p className="text-sm text-muted-foreground">{t("Verknüpfe dein Discord-Konto, damit wir deine Server anzeigen können.")}</p>
          <Button asChild className="mt-4"><a href="/api/auth/discord?mode=link">{t("Mit Discord verknüpfen")}</a></Button>
        </div>
      ) : mine.length === 0 ? (
        <div className="nx-card p-8 text-center text-sm text-muted-foreground">
          {t("Keine Server gefunden, die du verwalten darfst. Wenn du gerade Rechte bekommen hast, klicke auf „Liste aktualisieren“.")}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {mine.map((g) => {
            const on = presentMap.get(g.guildId);
            const own = customMap.get(g.guildId);
            const icon = guildIconUrl(g.guildId, g.iconHash);
            return (
              <div key={g.guildId} className="nx-card flex items-center gap-4 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {icon ? <img src={icon} alt="" className="size-14 shrink-0 rounded-2xl" /> : <Initials name={g.name} />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{g.name}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {g.isOwner && <Pill>{t("Inhaber")}</Pill>}
                    {on ? <Pill tone="success" dot>{t("Bot ist drauf")}</Pill> : <Pill tone="neutral">{t("Bot fehlt")}</Pill>}
                    {own && <Pill tone="brand">{t("Eigener Bot:")} {own.name}</Pill>}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col gap-1.5">
                  {(on || own) && <ManageButton guildId={g.guildId} />}
                  <Button asChild size="sm" variant="outline"><Link href={`/servers/${g.guildId}`}><Settings2 /> {t("Einstellungen")}</Link></Button>
                  {!on && clientId && !own && (
                    <Button asChild size="sm" variant="outline"><a href={inviteUrl(clientId, g.guildId)} target="_blank" rel="noreferrer"><ExternalLink /> {t("Einladen")}</a></Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {!clientId && <p className="mt-4 text-xs text-muted-foreground">{t("Hinweis: DISCORD_CLIENT_ID ist nicht gesetzt – der Einladen-Knopf erscheint, sobald die Anwendungs-ID in der .env steht.")}</p>}
    </div>
  );
}
