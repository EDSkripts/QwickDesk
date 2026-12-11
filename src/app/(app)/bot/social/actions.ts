"use server";

import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { encryptSecret } from "@/lib/server/crypto";
import { INSTAGRAM_TOKEN_DAYS } from "@/lib/server/social-api";
import { SOCIAL_PLATFORMS, isExternalFeed, isTokenPlatform, normalizeHandle } from "@/lib/bot/social-platforms";

const feedInput = z.object({
  id: z.string().optional(),
  platform: z.enum(SOCIAL_PLATFORMS),
  name: z.string().trim().min(2).max(60),
  source: z.string().trim().min(2).max(500),
  channelId: z.string().regex(/^\d{17,20}$/, "Bitte einen Kanal wählen"),
  message: z.string().trim().min(1).max(1000),
  mentionRoleId: z.string().regex(/^\d{17,20}$/).nullable(),
  enabled: z.boolean(),
  /** Nur Instagram: neuer Zugangsschlüssel (leer = unverändert). Wird nie an den Browser zurückgegeben. */
  accessToken: z.string().trim().max(1000).optional(),
  /** Instagram/TikTok: gespeicherte Verbindung entfernen */
  clearToken: z.boolean().optional(),
});

function normalizeSource(platform: string, source: string) {
  if (platform === "YOUTUBE") {
    const id = source.match(/(UC[\w-]{22})/)?.[1];
    if (!id) throw new ActionError("Bitte die YouTube-Kanal-ID angeben (beginnt mit „UC“, zu finden unter Kanal → Info → Teilen → Kanal-ID kopieren).");
    return id;
  }
  if (platform === "TWITCH") {
    const login = source.replace(/^https?:\/\/(www\.)?twitch\.tv\//i, "").replace(/\/.*$/, "").toLowerCase();
    if (!/^[a-z0-9_]{3,25}$/.test(login)) throw new ActionError("Ungültiger Twitch-Name.");
    return login;
  }
  if (isTokenPlatform(platform)) {
    if (isExternalFeed(platform, source)) return new URL(source).toString();
    const handle = normalizeHandle(platform, source);
    if (!handle) throw new ActionError(platform === "INSTAGRAM" ? "Bitte den Instagram-Namen (z. B. maavimmodding) oder eine Feed-URL angeben." : "Bitte den TikTok-Namen (z. B. @maavimmodding) oder eine Feed-URL angeben.");
    return handle;
  }
  let u: URL;
  try { u = new URL(source); } catch { throw new ActionError("Ungültige Feed-Adresse."); }
  if (!/^https?:$/.test(u.protocol)) throw new ActionError("Nur http(s)-Feeds sind erlaubt.");
  return u.toString();
}

export const saveSocialFeed = secureAction("bot.configure", feedInput, async ({ id, accessToken, clearToken, ...input }, user) => {
  const data = { ...input, source: normalizeSource(input.platform, input.source) };
  const prev = id ? await db.socialFeed.findUnique({ where: { id } }) : null;
  const sourceChanged = !prev || prev.source !== data.source || prev.platform !== data.platform;
  const noTokens = { accessTokenEnc: null, refreshTokenEnc: null, tokenExpiresAt: null, accountName: null };
  // Schlüssel gehören zum Konto: bei Plattformwechsel oder „Verbindung trennen“ verwerfen
  const tokens = clearToken || (prev && prev.platform !== data.platform) || !isTokenPlatform(data.platform)
    ? noTokens
    : data.platform === "INSTAGRAM" && accessToken
      ? { accessTokenEnc: encryptSecret(accessToken), tokenExpiresAt: new Date(Date.now() + (INSTAGRAM_TOKEN_DAYS - 10) * 86_400_000), accountName: null }
      : {};
  const feed = id
    ? await db.socialFeed.update({ where: { id }, data: { ...data, ...tokens, ...(sourceChanged || "accessTokenEnc" in tokens ? { lastItemId: null, isLive: false, lastError: null } : {}) } })
    : await db.socialFeed.create({ data: { ...data, ...tokens } });
  await enqueueDiscord("social.check", { feedId: feed.id }, `social-check:${feed.id}:${Math.floor(Date.now() / 5_000)}`);
  await recordEvent({ type: "social_feed_saved", category: "bot", module: "Social Media", actor: actorOf(user), source: "WEB", report: false, summary: `Feed „${feed.name}“ gespeichert`, audit: { action: id ? "update" : "create", entityType: "SocialFeed", entityId: feed.id } });
  return { ok: true, message: sourceChanged ? "Gespeichert – der erste Abruf merkt sich nur den aktuellen Stand, gepostet wird ab dem nächsten neuen Beitrag." : "Gespeichert." };
});

export const deleteSocialFeed = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const f = await db.socialFeed.findUnique({ where: { id } });
  if (!f) throw new ActionError("Nicht gefunden.");
  await db.socialFeed.delete({ where: { id } });
  await recordEvent({ type: "social_feed_deleted", category: "bot", module: "Social Media", actor: actorOf(user), source: "WEB", report: false, summary: `Feed „${f.name}“ gelöscht` });
  return { ok: true, message: "Gelöscht." };
});

export const checkSocialFeeds = secureAction("bot.configure", z.object({}), async () => {
  await enqueueDiscord("social.check", {}, `social-check:all:${Math.floor(Date.now() / 10_000)}`);
  return { ok: true, message: "Der Bot prüft alle Feeds jetzt." };
});
