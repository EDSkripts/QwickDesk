import { db } from "@/lib/server/db";
import { t } from "@/lib/i18n";
import { fillTemplate } from "@/lib/bot/modules";
import { newSince, parseFeed, type FeedItem } from "@/lib/bot/feeds";
import { recordError } from "@/lib/server/events";
import { fetchInstagram, fetchTikTok } from "@/lib/server/social-api";
import { isExternalFeed, isTokenPlatform } from "@/lib/bot/social-platforms";
import { socialApp } from "@/lib/server/social-apps";
import { textChannel } from "./common";
import { cfg, enabled } from "./state";

const MAX_BYTES = 2 * 1024 * 1024;
let lastRun = 0;

async function fetchText(url: string, init?: RequestInit) {
  const res = await fetch(url, { ...init, redirect: "follow", signal: AbortSignal.timeout(15_000), headers: { "user-agent": "QwickDeskBot/1.0 (+RSS)", ...(init?.headers ?? {}) } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_BYTES) throw new Error(t("Feed zu groß"));
  return new TextDecoder().decode(buf);
}

// ── Twitch (zentraler Zugang des QwickDesk-Teams) ──
let twitchToken: { clientId: string; value: string; until: number } | null = null;
async function twitchAuth() {
  const app = await socialApp("twitch");
  if (!app) throw new Error(t("Twitch ist noch nicht eingerichtet – das QwickDesk-Team hinterlegt den Zugang zentral"));
  const { id, secret } = app;
  if (twitchToken && twitchToken.clientId === id && twitchToken.until > Date.now() + 60_000) return { id, token: twitchToken.value };
  const res = await fetch("https://id.twitch.tv/oauth2/token", { method: "POST", body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: "client_credentials" }), signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(t("Twitch-Anmeldung fehlgeschlagen (HTTP {0})", res.status));
  const j = (await res.json()) as { access_token: string; expires_in: number };
  twitchToken = { clientId: id, value: j.access_token, until: Date.now() + j.expires_in * 1000 };
  return { id, token: j.access_token };
}

async function checkOne(f: Awaited<ReturnType<typeof db.socialFeed.findMany>>[number]) {
  let post: (FeedItem & { game?: string })[] = [];
  let lastItemId = f.lastItemId;
  let isLive = f.isLive;
  if (f.platform === "TWITCH") {
    const { id, token } = await twitchAuth();
    const res = await fetch(`https://api.twitch.tv/helix/streams?user_login=${encodeURIComponent(f.source)}`, { headers: { "Client-Id": id, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
    if (res.status === 401) twitchToken = null;
    if (!res.ok) throw new Error(t("Twitch-API HTTP {0}", res.status));
    const s = ((await res.json()) as { data: { id: string; user_name: string; title: string; game_name: string }[] }).data[0];
    if (s && !f.isLive && s.id !== f.lastItemId) post = [{ id: s.id, title: s.title, url: `https://twitch.tv/${f.source}`, author: s.user_name, game: s.game_name }];
    isLive = !!s;
    if (s) lastItemId = s.id;
  } else if (isTokenPlatform(f.platform) && !isExternalFeed(f.platform, f.source)) {
    // Instagram/TikTok über die offizielle API (Zugangsschlüssel am Feed)
    const items = f.platform === "INSTAGRAM" ? await fetchInstagram(f) : await fetchTikTok(f);
    post = newSince(items, f.lastItemId);
    if (items[0]) lastItemId = items[0].id;
  } else {
    const url = f.platform === "YOUTUBE" ? `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(f.source)}` : f.source;
    const items = parseFeed(await fetchText(url));
    post = newSince(items, f.lastItemId);
    if (items[0]) lastItemId = items[0].id;
  }
  const ch = post.length ? await textChannel(f.channelId) : null;
  if (post.length && !ch) throw new Error(t("Discord-Kanal nicht gefunden"));
  for (const p of post) {
    const content = fillTemplate(f.message, { title: p.title, url: p.url, author: p.author, game: p.game ?? "", mention: f.mentionRoleId ? `<@&${f.mentionRoleId}>` : "" }).slice(0, 2000);
    await ch!.send({ content, allowedMentions: { roles: f.mentionRoleId ? [f.mentionRoleId] : [] } });
  }
  await db.socialFeed.update({ where: { id: f.id }, data: { lastItemId, isLive, lastCheckedAt: new Date(), lastError: null } });
}

export async function check(opts: { feedId?: string; force?: boolean } = {}) {
  if (!enabled("social") && !opts.feedId && !opts.force) return t("Modul inaktiv");
  if (!opts.force && !opts.feedId && Date.now() - lastRun < cfg("social").intervalMin * 60_000) return t("noch nicht fällig");
  if (!opts.feedId) lastRun = Date.now();
  const feeds = await db.socialFeed.findMany({ where: { enabled: true, ...(opts.feedId ? { id: opts.feedId } : {}) } });
  let ok = 0;
  for (const f of feeds) {
    try { await checkOne(f); ok++; } catch (e) {
      const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300);
      await db.socialFeed.update({ where: { id: f.id }, data: { lastCheckedAt: new Date(), lastError: msg } }).catch(() => undefined);
      // Fehlende Zugangsdaten sind Konfiguration, kein Systemfehler
      if (!/noch nicht eingerichtet|Zugangsschlüssel|nicht verbunden|neu verbinden|neu eintragen/.test(msg)) await recordError("bot", e, `Social-Feed „${f.name}“`);
    }
  }
  return t("{0}/{1} Feeds geprüft", ok, feeds.length);
}
