import { db } from "./db";
import { t as tt } from "@/lib/i18n";
import { decryptSecret, encryptSecret } from "./crypto";
import { parseInstagramMedia, parseTikTokVideos } from "@/lib/bot/social-platforms";
import { socialApp, socialRedirectUri } from "./social-apps";
import type { FeedItem } from "@/lib/bot/feeds";

/**
 * Offizielle APIs von Instagram (Instagram API mit Instagram-Login) und TikTok (Display API v2).
 * Die App-Zugänge hinterlegt das QwickDesk-Team zentral; die Schlüssel der einzelnen Konten
 * entstehen über „Mit … verbinden“ und liegen nur verschlüsselt am Feed. Nichts davon geht an den Browser.
 */

const TIMEOUT = 15_000;
const DAY = 86_400_000;

type FeedTokens = { id: string; source: string; accessTokenEnc: string | null; refreshTokenEnc: string | null; tokenExpiresAt: Date | null; accountName: string | null };

async function json<T>(res: Response, what: string): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: string } | string; error_description?: string };
  if (!res.ok) {
    const err = typeof body.error === "string" ? body.error_description || body.error : body.error?.message;
    throw new Error(`${what}: HTTP ${res.status}${err ? ` – ${String(err).slice(0, 160)}` : ""}`);
  }
  return body;
}

// ── Instagram ─────────────────────────────────────────────────────────────

/** Langlebiger Instagram-Schlüssel gilt 60 Tage; wir erneuern ihn, sobald weniger als 10 Tage übrig sind. */
export const INSTAGRAM_TOKEN_DAYS = 60;

async function instagramToken(f: FeedTokens): Promise<string> {
  if (!f.accessTokenEnc) throw new Error(tt("Instagram-Konto ist noch nicht verbunden"));
  let token = decryptSecret(f.accessTokenEnc);
  if (f.tokenExpiresAt && f.tokenExpiresAt.getTime() - Date.now() < 10 * DAY) {
    try {
      const url = new URL("https://graph.instagram.com/refresh_access_token");
      url.search = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: token }).toString();
      const r = await json<{ access_token: string; expires_in: number }>(await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) }), tt("Instagram-Erneuerung"));
      token = r.access_token;
      await db.socialFeed.update({ where: { id: f.id }, data: { accessTokenEnc: encryptSecret(token), tokenExpiresAt: new Date(Date.now() + r.expires_in * 1000) } });
    } catch (e) {
      // Abgelaufen → klare Meldung; sonst mit dem alten Schlüssel weiterarbeiten
      if (f.tokenExpiresAt.getTime() < Date.now()) throw new Error(tt("Instagram-Verbindung abgelaufen – bitte neu verbinden ({0})", e instanceof Error ? e.message : tt("Fehler")));
    }
  }
  return token;
}

export async function fetchInstagram(f: FeedTokens): Promise<FeedItem[]> {
  const token = await instagramToken(f);
  const url = new URL("https://graph.instagram.com/me/media");
  url.search = new URLSearchParams({ fields: "id,caption,permalink,timestamp,username", limit: "10", access_token: token }).toString();
  const items = parseInstagramMedia(await json(await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) }), tt("Instagram-API")), f.source);
  const name = items[0]?.author;
  if (name && name !== f.accountName) await db.socialFeed.update({ where: { id: f.id }, data: { accountName: name } });
  return items;
}

/** Zugang für „Mit Instagram verbinden“ (Instagram API mit Instagram-Login). */
export async function instagramConfig() {
  const app = await socialApp("instagram");
  if (!app || !process.env.APP_URL) return null;
  return { appId: app.id, appSecret: app.secret, redirectUri: socialRedirectUri("instagram") };
}

/** Code aus dem Rücksprung → kurzlebiger → langlebiger Schlüssel (60 Tage), verschlüsselt am Feed speichern. */
export async function connectInstagram(feedId: string, code: string) {
  const cfg = await instagramConfig();
  if (!cfg) throw new Error(tt("Instagram ist noch nicht eingerichtet"));
  const short = await json<{ access_token?: string; data?: { access_token?: string }[] }>(
    await fetch("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: cfg.appId, client_secret: cfg.appSecret, grant_type: "authorization_code", redirect_uri: cfg.redirectUri, code: code.replace(/#_$/, "") }),
      signal: AbortSignal.timeout(TIMEOUT),
    }),
    tt("Instagram-Anmeldung"),
  );
  const shortToken = short.access_token ?? short.data?.[0]?.access_token;
  if (!shortToken) throw new Error(tt("Instagram-Anmeldung: kein Schlüssel erhalten"));
  const longUrl = new URL("https://graph.instagram.com/access_token");
  longUrl.search = new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: cfg.appSecret, access_token: shortToken }).toString();
  const long = await json<{ access_token: string; expires_in: number }>(await fetch(longUrl, { signal: AbortSignal.timeout(TIMEOUT) }), tt("Instagram-Langzeitschlüssel"));
  let accountName: string | null = null;
  try {
    const me = new URL("https://graph.instagram.com/me");
    me.search = new URLSearchParams({ fields: "username", access_token: long.access_token }).toString();
    accountName = (await json<{ username?: string }>(await fetch(me, { signal: AbortSignal.timeout(TIMEOUT) }), tt("Instagram-Profil"))).username ?? null;
  } catch { /* Name ist optional */ }
  await db.socialFeed.update({
    where: { id: feedId },
    data: { accessTokenEnc: encryptSecret(long.access_token), refreshTokenEnc: null, tokenExpiresAt: new Date(Date.now() + (long.expires_in || INSTAGRAM_TOKEN_DAYS * 86_400) * 1000), accountName, lastError: null, lastItemId: null },
  });
  return accountName;
}

// ── TikTok ────────────────────────────────────────────────────────────────

export async function tiktokConfig() {
  const app = await socialApp("tiktok");
  if (!app || !process.env.APP_URL) return null;
  return { clientKey: app.id, clientSecret: app.secret, redirectUri: socialRedirectUri("tiktok") };
}

type TikTokToken = { access_token: string; expires_in: number; refresh_token: string; refresh_expires_in: number; open_id: string };

async function tiktokTokenRequest(params: Record<string, string>): Promise<TikTokToken> {
  const cfg = await tiktokConfig();
  if (!cfg) throw new Error(tt("TikTok ist noch nicht eingerichtet – das QwickDesk-Team hinterlegt den Zugang zentral"));
  const res = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: cfg.clientKey, client_secret: cfg.clientSecret, ...params }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const r = await json<Partial<TikTokToken>>(res, tt("TikTok-Anmeldung"));
  if (!r.access_token || !r.refresh_token) throw new Error(tt("TikTok-Anmeldung: keine Zugangsdaten erhalten"));
  return r as TikTokToken;
}

/** Tauscht den Code aus dem „Mit TikTok verbinden“-Rücksprung gegen Schlüssel und speichert sie am Feed. */
export async function connectTikTok(feedId: string, code: string) {
  const cfg = await tiktokConfig();
  if (!cfg) throw new Error(tt("TikTok ist nicht eingerichtet"));
  const t = await tiktokTokenRequest({ code, grant_type: "authorization_code", redirect_uri: cfg.redirectUri });
  let accountName: string | null = null;
  try {
    const res = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=display_name", { headers: { Authorization: `Bearer ${t.access_token}` }, signal: AbortSignal.timeout(TIMEOUT) });
    accountName = (await json<{ data?: { user?: { display_name?: string } } }>(res, tt("TikTok-Profil"))).data?.user?.display_name ?? null;
  } catch { /* Anzeigename ist optional */ }
  await db.socialFeed.update({
    where: { id: feedId },
    data: { accessTokenEnc: encryptSecret(t.access_token), refreshTokenEnc: encryptSecret(t.refresh_token), tokenExpiresAt: new Date(Date.now() + t.expires_in * 1000), accountName, lastError: null, lastItemId: null },
  });
  return accountName;
}

async function tiktokAccess(f: FeedTokens): Promise<string> {
  if (!f.refreshTokenEnc) throw new Error(tt("TikTok-Konto ist noch nicht verbunden"));
  if (f.accessTokenEnc && f.tokenExpiresAt && f.tokenExpiresAt.getTime() - Date.now() > 5 * 60_000) return decryptSecret(f.accessTokenEnc);
  const t = await tiktokTokenRequest({ grant_type: "refresh_token", refresh_token: decryptSecret(f.refreshTokenEnc) }).catch((e) => {
    throw new Error(tt("TikTok-Verbindung abgelaufen – bitte neu verbinden ({0})", e instanceof Error ? e.message : tt("Fehler")));
  });
  await db.socialFeed.update({ where: { id: f.id }, data: { accessTokenEnc: encryptSecret(t.access_token), refreshTokenEnc: encryptSecret(t.refresh_token), tokenExpiresAt: new Date(Date.now() + t.expires_in * 1000) } });
  return t.access_token;
}

export async function fetchTikTok(f: FeedTokens): Promise<FeedItem[]> {
  const token = await tiktokAccess(f);
  const res = await fetch("https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,share_url,create_time", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ max_count: 10 }),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  return parseTikTokVideos(await json(res, tt("TikTok-API")), f.source);
}
