import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { SocialEditor } from "./editor";
import { tiktokConfig } from "@/lib/server/social-api";
import type { SocialPlatform } from "@/lib/bot/social-platforms";

export const metadata: Metadata = { title: "Social-Media-Benachrichtigungen" };

export default async function SocialPage({ searchParams }: { searchParams: Promise<{ tiktok?: string }> }) {
  const { tiktok } = await searchParams;
  const [m, { channels, roles }, feeds] = await Promise.all([loadModule("social"), loadGuildCache(), db.socialFeed.findMany({ orderBy: { createdAt: "asc" } })]);
  // Nur ob Twitch-Zugangsdaten existieren – niemals die Werte selbst an den Browser geben
  const twitchConfigured = !!(process.env.TWITCH_CLIENT_ID && process.env.TWITCH_CLIENT_SECRET);
  const tiktokCfg = tiktokConfig();
  const tiktokRedirect = tiktokCfg?.redirectUri ?? `${(process.env.APP_URL ?? "").replace(/\/$/, "")}/api/social/tiktok/callback`;
  return (
    <>
      <ModuleHeader moduleKey="social" enabled={m.enabled} />
      <SocialEditor initial={m.config} channels={channels} roles={roles} twitchConfigured={twitchConfigured} tiktokConfigured={!!tiktokCfg} tiktokRedirect={tiktokRedirect} tiktokResult={tiktok ?? null}
        feeds={feeds.map((f) => ({ id: f.id, platform: f.platform as SocialPlatform, name: f.name, source: f.source, channelId: f.channelId, message: f.message, mentionRoleId: f.mentionRoleId, enabled: f.enabled, isLive: f.isLive, lastCheckedAt: f.lastCheckedAt?.toISOString() ?? null, lastError: f.lastError, connected: !!(f.accessTokenEnc || f.refreshTokenEnc), accountName: f.accountName }))} />
    </>
  );
}
