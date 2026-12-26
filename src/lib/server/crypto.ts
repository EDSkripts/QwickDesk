import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { t } from "@/lib/i18n";

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

function encryptionKey(): Buffer {
  const raw = process.env.APP_ENCRYPTION_KEY;
  if (!raw) throw new Error(t("APP_ENCRYPTION_KEY ist nicht gesetzt"));
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error(t("APP_ENCRYPTION_KEY muss 32 Byte (Base64) lang sein"));
  return key;
}

/** AES-256-GCM. Format: v1.<iv>.<tag>.<ciphertext> (Base64url) */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), enc.toString("base64url")].join(".");
}

export function decryptSecret(payload: string): string {
  const [v, iv, tag, data] = payload.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error(t("Ungültiges Secret-Format"));
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

/** Maskiert ein Secret für die Anzeige: nur die letzten 4 Zeichen bleiben sichtbar. */
export function maskSecret(value: string | null | undefined): string | null {
  if (!value) return null;
  return `••••••••${value.slice(-4)}`;
}
