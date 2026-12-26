import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { SocialEditor } from "./editor";
import { instagramConfig, tiktokConfig } from "@/lib/server/social-api";
import { socialApp } from "@/lib/server/social-apps";
import type { SocialPlatform } from "@/lib/bot/social-platforms";

export const metadata: Metadata = { get title() { return t("Social-Media-Benachrichtigungen"); } };

export default async function SocialPage({ searchParams }: { searchParams: Promise<{ tiktok?: string; instagram?: string }> }) {
  const { tiktok, instagram } = await searchParams;
  const [m, { channels, roles }, feeds] = await Promise.all([loadModule("social"), loadGuildCache(), db.socialFeed.findMany({ orderBy: { createdAt: "asc" } })]);
  // Nur ob die zentralen Zugänge existieren – niemals die Werte selbst an den Browser geben
  const [twitch, tiktokCfg, instagramCfg] = await Promise.all([socialApp("twitch"), tiktokConfig(), instagramConfig()]);
  return (
    <>
      <ModuleHeader moduleKey="social" enabled={m.enabled} />
      <SocialEditor initial={m.config} channels={channels} roles={roles} twitchConfigured={!!twitch} tiktokConfigured={!!tiktokCfg} instagramConfigured={!!instagramCfg} connectResult={tiktok ? { platform: "TikTok", code: tiktok } : instagram ? { platform: "Instagram", code: instagram } : null}
        feeds={feeds.map((f) => ({ id: f.id, platform: f.platform as SocialPlatform, name: f.name, source: f.source, channelId: f.channelId, message: f.message, mentionRoleId: f.mentionRoleId, enabled: f.enabled, isLive: f.isLive, lastCheckedAt: f.lastCheckedAt?.toISOString() ?? null, lastError: f.lastError, connected: !!(f.accessTokenEnc || f.refreshTokenEnc), accountName: f.accountName }))} />
    </>
  );
}
