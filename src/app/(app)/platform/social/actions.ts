"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { encryptSecret } from "@/lib/server/crypto";
import { mainDb } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { isPlatformAdmin } from "@/lib/server/features";
import { SOCIAL_APPS_KEY, SOCIAL_APP_KEYS, clearSocialAppsCache, loadStoredSocialApps, type StoredSocialApps } from "@/lib/server/social-apps";

const LABEL = { twitch: "Twitch", tiktok: "TikTok", instagram: "Instagram" } as const;

async function team(userId: string) {
  if (!(await isPlatformAdmin(userId))) throw new ActionError(t("Nur das QwickDesk-Team kann Plattform-Zugänge verwalten."));
}

async function store(list: StoredSocialApps, userId: string) {
  const value = list as unknown as object;
  await mainDb.setting.upsert({ where: { key: SOCIAL_APPS_KEY }, create: { key: SOCIAL_APPS_KEY, value, updatedById: userId }, update: { value, updatedById: userId } });
  clearSocialAppsCache();
}

const key = z.enum(SOCIAL_APP_KEYS);

export const saveSocialApp = secureAction(null, z.object({
  key,
  id: z.string().trim().min(4, "Kennung ist zu kurz").max(200).regex(/^[\w.-]+$/, "Die Kennung enthält ungültige Zeichen"),
  /** Leer = vorhandenes Geheimnis behalten */
  secret: z.string().trim().max(500).default(""),
}), async ({ key, id, secret }, user) => {
  await team(user.id);
  const list = await loadStoredSocialApps(true);
  const prev = list[key];
  if (!secret && !prev) throw new ActionError(t("Bitte das Geheimnis (Client Secret) eintragen."));
  if (secret && secret.length < 8) throw new ActionError(t("Das Geheimnis ist zu kurz."));
  list[key] = { id, secretEnc: secret ? encryptSecret(secret) : prev!.secretEnc, updatedAt: new Date().toISOString() };
  await store(list, user.id);
  await recordEvent({ type: "social_app_saved", category: "settings", module: "Social Media", actor: actorOf(user), source: "WEB", summary: t("{0}-Zugang {1}", LABEL[key], prev ? t("geändert") : "hinterlegt"), audit: { action: "update", entityType: "SocialApp", entityId: key } }, mainDb);
  return { ok: true, message: t("{0}-Zugang gespeichert. Alle Server können ihn ab sofort nutzen.", LABEL[key]) };
});

export const removeSocialApp = secureAction(null, z.object({ key }), async ({ key }, user) => {
  await team(user.id);
  const list = await loadStoredSocialApps(true);
  if (!list[key]) return { ok: true };
  delete list[key];
  await store(list, user.id);
  await recordEvent({ type: "social_app_removed", category: "settings", module: "Social Media", actor: actorOf(user), source: "WEB", summary: t("{0}-Zugang entfernt", LABEL[key]), audit: { action: "delete", entityType: "SocialApp", entityId: key } }, mainDb);
  return { ok: true, message: t("{0}-Zugang entfernt.", LABEL[key]) };
});
