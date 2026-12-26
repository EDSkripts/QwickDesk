import type { FeedItem } from "./feeds";
import { t } from "@/lib/i18n";

/** Plattformen der Social-Media-Benachrichtigungen. */
export const SOCIAL_PLATFORMS = ["YOUTUBE", "TWITCH", "RSS", "INSTAGRAM", "TIKTOK"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

/** Plattformen, die über eine offizielle API mit Zugangsschlüssel abgefragt werden (alternativ über eine Feed-URL). */
export const TOKEN_PLATFORMS = ["INSTAGRAM", "TIKTOK"] as const;
export type TokenPlatform = (typeof TOKEN_PLATFORMS)[number];
export const isTokenPlatform = (p: string): p is TokenPlatform => (TOKEN_PLATFORMS as readonly string[]).includes(p);

const PROFILE_HOSTS: Record<TokenPlatform, RegExp> = {
  INSTAGRAM: /(^|\.)instagram\.com$/i,
  TIKTOK: /(^|\.)tiktok\.com$/i,
};

/**
 * Instagram/TikTok können entweder über die offizielle API (Quelle = Benutzername)
 * oder über einen externen RSS-Feed (Quelle = Feed-URL, z. B. von rss.app) laufen.
 * Ein Link auf das Profil selbst zählt als Benutzername, nicht als Feed.
 */
export function isExternalFeed(platform: TokenPlatform, source: string): boolean {
  if (!/^https?:\/\//i.test(source)) return false;
  try {
    return !PROFILE_HOSTS[platform].test(new URL(source).hostname);
  } catch {
    return false;
  }
}

/** Benutzername aus „@name“, „name“ oder einem Profil-Link; null, wenn ungültig. */
export function normalizeHandle(platform: TokenPlatform, source: string): string | null {
  let s = source.trim();
  if (/^https?:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      if (!PROFILE_HOSTS[platform].test(u.hostname)) return null;
      s = u.pathname.split("/").filter(Boolean)[0] ?? "";
    } catch {
      return null;
    }
  }
  s = s.replace(/^@/, "").toLowerCase();
  const ok = platform === "INSTAGRAM" ? /^[a-z0-9._]{1,30}$/ : /^[a-z0-9._]{2,24}$/;
  return ok.test(s) ? s : null;
}

/** Erste Zeile einer Bildunterschrift als Titel (Discord-freundlich gekürzt). */
export function captionTitle(text: string | null | undefined, fallback: string): string {
  const line = (text ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  if (!line) return fallback;
  return line.length > 120 ? `${line.slice(0, 117).trimEnd()}…` : line;
}

type InstagramMedia = { data?: { id: string; caption?: string; permalink?: string; username?: string; timestamp?: string }[] };

/** Antwort von graph.instagram.com/me/media → neueste zuerst. */
export function parseInstagramMedia(json: InstagramMedia, fallbackAuthor: string): FeedItem[] {
  return (json.data ?? [])
    .filter((m) => m.id && m.permalink)
    .sort((a, b) => (b.timestamp ?? "").localeCompare(a.timestamp ?? ""))
    .map((m) => ({ id: m.id, title: captionTitle(m.caption, t("Neuer Beitrag")), url: m.permalink!, author: m.username ?? fallbackAuthor }));
}

type TikTokVideos = { data?: { videos?: { id: string; title?: string; video_description?: string; share_url?: string; create_time?: number }[] }; error?: { code?: string; message?: string } };

/** Antwort von open.tiktokapis.com/v2/video/list → neueste zuerst. */
export function parseTikTokVideos(json: TikTokVideos, author: string): FeedItem[] {
  if (json.error?.code && json.error.code !== "ok") throw new Error(t("TikTok-API: {0}", json.error.message || json.error.code));
  return (json.data?.videos ?? [])
    .filter((v) => v.id)
    .sort((a, b) => (b.create_time ?? 0) - (a.create_time ?? 0))
    .map((v) => ({
      id: v.id,
      title: captionTitle(v.title || v.video_description, t("Neues Video")),
      url: v.share_url || `https://www.tiktok.com/@${author}/video/${v.id}`,
      author,
    }));
}

/** Redirect-URI, die in der TikTok-App eingetragen werden muss. */
export const tiktokRedirectUri = (appUrl: string) => `${appUrl.replace(/\/$/, "")}/api/social/tiktok/callback`;
