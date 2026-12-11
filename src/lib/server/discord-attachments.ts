/**
 * Discord-Anhänge lokal sichern: Discord-CDN-Links laufen nach etwa 24 h ab,
 * daher lädt der Bot erlaubte Dateien sofort herunter und speichert sie im Upload-Verzeichnis.
 * Kein "server-only" – wird vom Bot-Prozess importiert.
 */
import { ALLOWED_MIME, MAX_UPLOAD_BYTES, storeFile } from "./storage";

const DISCORD_CDN = /^https:\/\/(cdn|media)\.discordapp\.(com|net)\//;

export function isCopyableAttachment(a: { url: string; mimeType: string; size: number }) {
  return DISCORD_CDN.test(a.url) && !!ALLOWED_MIME[a.mimeType] && a.size > 0 && a.size <= MAX_UPLOAD_BYTES;
}

/** Bildtyp am Inhalt erkennen – Discord meldet z. B. PNGs teils als image/webp. */
export function sniffImageMime(buf: Buffer): string | null {
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 4 && buf.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

/** Lokale Kopie anlegen. Gibt Speicherpfad und tatsächlichen MIME-Typ zurück – oder null (dann bleibt der Discord-Link). */
export async function copyDiscordAttachment(a: { url: string; filename: string; mimeType: string; size: number }): Promise<{ storagePath: string; mimeType: string } | null> {
  if (!isCopyableAttachment(a)) return null;
  try {
    const res = await fetch(a.url, { signal: AbortSignal.timeout(20_000), redirect: "error" });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_UPLOAD_BYTES) return null;
    const mimeType = a.mimeType.startsWith("image/") ? sniffImageMime(buf) : a.mimeType;
    if (!mimeType) return null;
    const stored = await storeFile(new File([new Uint8Array(buf)], a.filename, { type: mimeType }));
    return { storagePath: stored.storagePath, mimeType };
  } catch {
    return null;
  }
}
