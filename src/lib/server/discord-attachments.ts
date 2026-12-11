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

/** Gibt den relativen Speicherpfad zurück – oder null, wenn die Datei nicht kopiert werden kann (dann bleibt der Discord-Link). */
export async function copyDiscordAttachment(a: { url: string; filename: string; mimeType: string; size: number }): Promise<string | null> {
  if (!isCopyableAttachment(a)) return null;
  try {
    const res = await fetch(a.url, { signal: AbortSignal.timeout(20_000), redirect: "error" });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_UPLOAD_BYTES) return null;
    const stored = await storeFile(new File([new Uint8Array(buf)], a.filename, { type: a.mimeType }));
    return stored.storagePath;
  } catch {
    return null;
  }
}
