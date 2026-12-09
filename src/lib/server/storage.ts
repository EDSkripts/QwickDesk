import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomToken } from "./crypto";

/**
 * Sichere Dateiablage:
 *  - Dateien liegen außerhalb von /public und werden nur über geprüfte Routen ausgeliefert
 *  - zufällige Dateinamen (kein Path-Traversal, keine Kollisionen)
 *  - Größenlimit + Whitelist von MIME-Typen + Magic-Byte-Prüfung für Bilder/PDF
 */
export const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR ?? "./storage/uploads");
export const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_MB ?? 15) * 1024 * 1024;

export const ALLOWED_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
  "text/plain": "txt",
  "text/markdown": "md",
  "text/csv": "csv",
  "application/zip": "zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
};

const MAGIC: [string, number[]][] = [
  ["image/png", [0x89, 0x50, 0x4e, 0x47]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
  ["image/gif", [0x47, 0x49, 0x46, 0x38]],
  ["application/pdf", [0x25, 0x50, 0x44, 0x46]],
  ["application/zip", [0x50, 0x4b, 0x03, 0x04]],
];

/** Audio nur für Bot-Assets (Warteraum-Musik) */
export const AUDIO_MIME: Record<string, string> = { "audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/wav": "wav", "audio/x-wav": "wav" };

function magicOk(mime: string, buf: Buffer) {
  if (mime === "audio/mpeg") return buf.subarray(0, 3).toString() === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
  if (mime === "audio/ogg") return buf.subarray(0, 4).toString() === "OggS";
  if (mime === "audio/wav" || mime === "audio/x-wav") return buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WAVE";
  if (mime === "image/webp") return buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP";
  if (mime.startsWith("application/vnd.openxmlformats")) mime = "application/zip";
  const sig = MAGIC.find(([m]) => m === mime);
  if (!sig) return !buf.subarray(0, 512).includes(0); // Textformate: keine Nullbytes
  return sig[1].every((b, i) => buf[i] === b);
}

export class UploadError extends Error {}

export async function storeFile(file: File, opts?: { imagesOnly?: boolean; audioOnly?: boolean; maxBytes?: number }) {
  const max = opts?.maxBytes ?? MAX_UPLOAD_BYTES;
  if (file.size === 0) throw new UploadError("Leere Datei.");
  if (file.size > max) throw new UploadError(`Datei ist zu groß (max. ${Math.round(max / 1024 / 1024)} MB).`);
  const mime = file.type || "application/octet-stream";
  const ext = opts?.audioOnly ? AUDIO_MIME[mime] : ALLOWED_MIME[mime];
  if (!ext || (opts?.imagesOnly && !mime.startsWith("image/"))) throw new UploadError(opts?.audioOnly ? "Nur MP3, OGG oder WAV erlaubt." : "Dateityp nicht erlaubt.");
  const buf = Buffer.from(await file.arrayBuffer());
  if (!magicOk(mime, buf)) throw new UploadError("Dateiinhalt passt nicht zum Dateityp.");

  const now = new Date();
  const rel = path.posix.join(String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"), `${randomToken(18)}.${ext}`);
  const abs = path.join(UPLOAD_ROOT, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf, { flag: "wx" });
  const filename = file.name.replace(/[^\w.\- äöüÄÖÜß()]/g, "_").slice(0, 160) || `datei.${ext}`;
  return { storagePath: rel, mimeType: mime, size: file.size, filename };
}

export function storedFilePath(rel: string) {
  return safeAbs(rel);
}

function safeAbs(rel: string) {
  const abs = path.resolve(UPLOAD_ROOT, rel);
  if (!abs.startsWith(UPLOAD_ROOT + path.sep)) throw new UploadError("Ungültiger Pfad");
  return abs;
}

export async function readStoredFile(rel: string) {
  return readFile(safeAbs(rel));
}

export async function deleteStoredFile(rel: string | null | undefined) {
  if (!rel) return;
  await unlink(safeAbs(rel)).catch(() => {});
}
