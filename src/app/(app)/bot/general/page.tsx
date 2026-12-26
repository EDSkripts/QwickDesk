import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { requirePermission } from "@/lib/auth/dal";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { PageHeader } from "@/components/common/page";
import { BotLanguageForm, DiscordSettingsForm } from "../../discord/discord-client";

export const metadata: Metadata = { get title() { return t("Discord-Einstellungen"); } };

export default async function DiscordSettingsPage() {
  await requirePermission("bot.configure");
  const { settings: s, channels, roles, guildId } = await loadGuildCache();
  return (
    <>
      <PageHeader kicker={t("Bot-Einstellungen")} title={t("Kanäle & Rollen")} description={t("Kanäle, Rollen und Benachrichtigungen des Bots.")} />
      <div className="mb-5"><BotLanguageForm value={s?.botLocale === "de" ? "de" : "en"} /></div>
      <DiscordSettingsForm
        channels={channels} roles={roles}
        s={{
          guildId: s?.guildId ?? guildId, clientId: s?.clientId ?? process.env.DISCORD_CLIENT_ID ?? null, tokenMasked: null, envToken: false,
          ticketCategoryId: s?.ticketCategoryId ?? null, ticketLogChannelId: s?.ticketLogChannelId ?? null, transcriptChannelId: s?.transcriptChannelId ?? null,
          applicationChannelId: s?.applicationChannelId ?? null, notificationChannelId: s?.notificationChannelId ?? null, calendarChannelId: s?.calendarChannelId ?? null,
          announcementChannelId: s?.announcementChannelId ?? null, logChannelId: s?.logChannelId ?? null,
          supportRoleIds: s?.supportRoleIds ?? [], teamRoleIds: s?.teamRoleIds ?? [], applicationPingRoleIds: s?.applicationPingRoleIds ?? [],
          notifyTickets: s?.notifyTickets ?? true, notifyApplications: s?.notifyApplications ?? true, notifyEvents: s?.notifyEvents ?? true,
          notifyTasks: s?.notifyTasks ?? true, notifyAnnouncements: s?.notifyAnnouncements ?? true, dmApplicants: s?.dmApplicants ?? true,
        }}
      />
    </>
  );
}
