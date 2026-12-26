import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { mainDb as db } from "@/lib/server/db";
import { botAvatarUrl, guildIconUrl, inviteUrl, managedGuild } from "@/lib/server/guilds";
import { Pill } from "@/components/common/page";
import { CustomBotPanel } from "./custom-bot";
import { CustomBotTeamHint, CustomBotWip } from "./custom-bot-gate";
import { hasGuildFeature, isPlatformAdmin } from "@/lib/server/features";
import { ManageButton } from "../manage-button";
import { RetrySetup } from "./retry-setup";

export const metadata: Metadata = { get title() { return t("Server-Einstellungen"); } };

export default async function ServerSettingsPage({ params }: PageProps<"/servers/[guildId]">) {
  const { guildId } = await params;
  const user = await requireUser();
  const g = await managedGuild(user.id, guildId);
  if (!g) notFound();
  const [present, bot, unlocked, admin] = await Promise.all([
    db.guild.findUnique({ where: { id: guildId }, select: { memberCount: true, leftAt: true, tenantRequestedAt: true, tenantReadyAt: true, tenantError: true } }),
    db.customBot.findUnique({ where: { guildId } }),
    hasGuildFeature(guildId, "customBot"),
    isPlatformAdmin(user.id),
  ]);
  // „Eigener Bot“ ist noch in Arbeit: sichtbar, wenn für diesen Server freigeschaltet, für das QwickDesk-Team oder wenn schon einer hinterlegt ist
  const showCustomBot = unlocked || admin || !!bot;
  const clientId = process.env.DISCORD_CLIENT_ID;
  const icon = guildIconUrl(guildId, g.iconHash, 256);

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/servers" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> {t("Meine Server")}</Link>
      <div className="mb-6 flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {icon ? <img src={icon} alt="" className="size-16 rounded-2xl" /> : <div className="size-16 rounded-2xl bg-white/[0.06]" />}
        <div className="min-w-0">
          <p className="nx-kicker mb-1">{t("Server-Einstellungen")}</p>
          <h1 className="truncate text-2xl font-semibold tracking-[-0.03em]">{g.name}</h1>
        </div>
      </div>
      <div className="mb-6 flex flex-wrap gap-2">
        {present && !present.leftAt ? <Pill tone="success" dot>{t("QwickDesk-Bot ist auf dem Server ·")} {present.memberCount} {t("Mitglieder")}</Pill> : <Pill>{t("QwickDesk-Bot ist nicht auf dem Server")}</Pill>}
        {present?.tenantReadyAt ? <Pill tone="success">{t("Eigene Datenbank bereit")}</Pill> : present?.tenantRequestedAt && !present.tenantError ? <Pill tone="warning" dot>{t("Datenbank wird eingerichtet")}</Pill> : null}
      </div>
      {present?.tenantError && (
        <div className="mb-6 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <p className="font-medium text-destructive">{t("Einrichtung fehlgeschlagen")}</p>
          <p className="mt-1 break-words text-xs text-muted-foreground">{present.tenantError.slice(0, 400)}</p>
          <RetrySetup guildId={guildId} />
        </div>
      )}
      {((present && !present.leftAt) || bot) && (
        <div className="mb-6"><ManageButton guildId={guildId} size="default" label={t("Diesen Server verwalten")} /></div>
      )}

      {admin && <CustomBotTeamHint guildId={guildId} unlocked={unlocked} />}
      {!showCustomBot ? <CustomBotWip invite={present && !present.leftAt ? null : clientId ? inviteUrl(clientId, guildId) : null} /> : <CustomBotPanel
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
      />}

      <p className="mt-6 text-xs text-muted-foreground">
        {t("Module, Tickets und alle weiteren Einstellungen pro Server folgen im nächsten Umbauschritt.")}
      </p>
    </div>
  );
}
