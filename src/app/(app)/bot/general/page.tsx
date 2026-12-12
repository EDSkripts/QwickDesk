import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/dal";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { decryptSecret, maskSecret } from "@/lib/server/crypto";
import { PageHeader } from "@/components/common/page";
import { DiscordSettingsForm } from "../../discord/discord-client";

export const metadata: Metadata = { title: "Discord-Einstellungen" };

export default async function DiscordSettingsPage() {
  await requirePermission("bot.configure");
  const { settings: s, channels, roles, guildId } = await loadGuildCache();
  let tokenMasked: string | null = null;
  if (s?.botTokenEnc) {
    try { tokenMasked = maskSecret(decryptSecret(s.botTokenEnc)); } catch { tokenMasked = "•••• (nicht entschlüsselbar – APP_ENCRYPTION_KEY geändert?)"; }
  }
  return (
    <>
      <PageHeader kicker="Bot-Einstellungen" title="Verbindung & Kanäle" description="Verbindung, Kanäle, Rollen und Benachrichtigungen des Bots." />
      <DiscordSettingsForm
        channels={channels} roles={roles}
        s={{
          guildId: s?.guildId ?? guildId, clientId: s?.clientId ?? process.env.DISCORD_CLIENT_ID ?? null, tokenMasked, envToken: !!process.env.DISCORD_BOT_TOKEN,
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
