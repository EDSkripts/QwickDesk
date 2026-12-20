/**
 * Zentrale Zugänge der Social-Media-Plattformen (Twitch, TikTok, Instagram).
 * Das QwickDesk-Team trägt sie einmal im Team-Panel ein; sie gelten für alle Server.
 * Geheimnisse liegen nur verschlüsselt in der Hauptdatenbank und gehen nie an den Browser.
 * Kein „server-only“: der Bot liest die Zugänge ebenfalls. Fallback: Werte aus der .env.
 */
import { mainDb } from "./db";
import { decryptSecret } from "./crypto";

export const SOCIAL_APPS_KEY = "social:apps";
export const SOCIAL_APP_KEYS = ["twitch", "tiktok", "instagram"] as const;
export type SocialAppKey = (typeof SOCIAL_APP_KEYS)[number];

/** Gespeicherte Form: öffentliche Kennung im Klartext, Geheimnis verschlüsselt. */
export type StoredSocialApp = { id: string; secretEnc: string; updatedAt: string };
export type StoredSocialApps = Partial<Record<SocialAppKey, StoredSocialApp>>;
export type SocialAppCredentials = { id: string; secret: string; source: "panel" | "env" };

const ENV: Record<SocialAppKey, [string, string]> = {
  twitch: ["TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET"],
  tiktok: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"],
  instagram: ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"],
};

export function parseSocialApps(value: unknown): StoredSocialApps {
  const out: StoredSocialApps = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  for (const k of SOCIAL_APP_KEYS) {
    const v = (value as Record<string, unknown>)[k];
    if (v && typeof v === "object" && typeof (v as StoredSocialApp).id === "string" && typeof (v as StoredSocialApp).secretEnc === "string") {
      out[k] = { id: (v as StoredSocialApp).id, secretEnc: (v as StoredSocialApp).secretEnc, updatedAt: String((v as StoredSocialApp).updatedAt ?? "") };
    }
  }
  return out;
}

let cache: { at: number; value: StoredSocialApps } | null = null;

export async function loadStoredSocialApps(fresh = false): Promise<StoredSocialApps> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.value;
  const row = await mainDb.setting.findUnique({ where: { key: SOCIAL_APPS_KEY } }).catch(() => null);
  const value = parseSocialApps(row?.value);
  cache = { at: Date.now(), value };
  return value;
}

export function clearSocialAppsCache() {
  cache = null;
}

/** Zugang einer Plattform: zuerst aus dem Team-Panel, sonst aus der .env; null, wenn keiner hinterlegt ist. */
export async function socialApp(key: SocialAppKey): Promise<SocialAppCredentials | null> {
  const stored = (await loadStoredSocialApps())[key];
  if (stored) {
    try {
      return { id: stored.id, secret: decryptSecret(stored.secretEnc), source: "panel" };
    } catch {
      /* defekter Eintrag → .env versuchen */
    }
  }
  const [idVar, secretVar] = ENV[key];
  const id = process.env[idVar]?.trim(), secret = process.env[secretVar]?.trim();
  return id && secret ? { id, secret, source: "env" } : null;
}

/** Rücksprung-Adresse, die in der Entwickler-App der Plattform eingetragen werden muss. */
export function socialRedirectUri(key: "tiktok" | "instagram", appUrl = process.env.APP_URL ?? "") {
  return `${appUrl.replace(/\/$/, "")}/api/social/${key}/callback`;
}
