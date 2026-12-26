import "server-only";
import { t } from "@/lib/i18n";
import { createHmac } from "node:crypto";
import { safeEqual } from "./crypto";

/**
 * Kurzlebiger, signierter Installations-Link für den QR-Code auf „Apps & Downloads“.
 * Ein angemeldeter Benutzer erzeugt ihn am PC; das Handy kann damit ohne Anmeldung die
 * Installationsseite öffnen und die Android-App herunterladen. Der Link berechtigt zu NICHTS
 * anderem (keine Dashboard-Daten) und läuft nach 30 Minuten ab.
 *
 * Format: <ablauf-unix-sek>.<user-id>.<hmac-sha256 base64url>
 */
export const INSTALL_TOKEN_TTL_S = 30 * 60;

function key() {
  const raw = process.env.APP_ENCRYPTION_KEY;
  if (!raw) throw new Error(t("APP_ENCRYPTION_KEY ist nicht gesetzt"));
  // eigener, abgeleiteter Schlüssel – nicht derselbe wie für die Secret-Verschlüsselung
  return createHmac("sha256", Buffer.from(raw, "base64")).update("nexora:install-token:v1").digest();
}

const sign = (payload: string) => createHmac("sha256", key()).update(payload).digest("base64url");

export function createInstallToken(userId: string, now = Date.now()) {
  const payload = `${Math.floor(now / 1000) + INSTALL_TOKEN_TTL_S}.${userId}`;
  return `${payload}.${sign(payload)}`;
}

/** Gibt die User-ID zurück, wenn der Token echt und nicht abgelaufen ist. */
export function verifyInstallToken(token: string | null | undefined, now = Date.now()): string | null {
  if (!token || token.length > 200) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [exp, userId, sig] = parts;
  if (!/^\d{10}$/.test(exp) || !/^[a-z0-9]{10,40}$/i.test(userId)) return null;
  if (!safeEqual(sig, sign(`${exp}.${userId}`))) return null;
  if (Number(exp) * 1000 < now) return null;
  return userId;
}
