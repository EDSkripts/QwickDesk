import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { t } from "@/lib/i18n";
import path from "node:path";
import { randomToken } from "./crypto";

/**
 * Sichere Dateiablage:
 *  - Dateien liegen außerhalb von /public und werden nur über geprüfte Routen ausgeliefert
 *  - zufällige Dateinamen (kein Path-Traversal, keine Kollisionen)
 *  - Größenlimit + Whitelist von MIME-Typen + Magic-Byte-Prüfung für Bilder/PDF
 */
// turbopackIgnore: Pfade sind erst zur Laufzeit bekannt – verhindert, dass der Build das ganze Projekt ins Deploy-Paket aufnimmt
export const UPLOAD_ROOT = path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR ?? "./storage/uploads");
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

/** Anhänge in Bewerbungen: Dokumente, Bilder, Videos, Audio, ZIP */
export const APPLICATION_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "audio/mpeg": "mp3",
  "application/zip": "zip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
};
/** Dateiendung → Typ, falls der Browser keinen (sinnvollen) Typ mitschickt */
const EXT_MIME: Record<string, string> = Object.fromEntries(Object.entries(APPLICATION_MIME).map(([m, e]) => [e, m]));
EXT_MIME.jpeg = "image/jpeg";
EXT_MIME.m4v = "video/mp4";

/** Audio nur für Bot-Assets (Warteraum-Musik) */
export const AUDIO_MIME: Record<string, string> = { "audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/wav": "wav", "audio/x-wav": "wav" };

function magicOk(mime: string, buf: Buffer) {
  if (mime === "video/mp4" || mime === "video/quicktime") return ["ftyp", "moov", "mdat", "wide", "free"].includes(buf.subarray(4, 8).toString("latin1"));
  if (mime === "video/webm") return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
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

/** Typ einer Datei – bei fehlender Browserangabe über die Endung (nur für bekannte Bewerbungs-Typen). */
export function applicationMime(file: { type: string; name: string }) {
  if (file.type && APPLICATION_MIME[file.type]) return file.type;
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  return EXT_MIME[ext] ?? file.type ?? "";
}

export async function storeFile(file: File, opts?: { imagesOnly?: boolean; audioOnly?: boolean; applicationOnly?: boolean; maxBytes?: number }) {
  const max = opts?.maxBytes ?? MAX_UPLOAD_BYTES;
  if (file.size === 0) throw new UploadError(t("„{0}“ ist leer.", file.name));
  if (file.size > max) throw new UploadError(t("„{0}“ ist zu groß (max. {1} MB).", file.name, Math.round(max / 1024 / 1024)));
  const mime = opts?.applicationOnly ? applicationMime(file) : file.type || "application/octet-stream";
  const ext = opts?.audioOnly ? AUDIO_MIME[mime] : opts?.applicationOnly ? APPLICATION_MIME[mime] : ALLOWED_MIME[mime];
  if (!ext || (opts?.imagesOnly && !mime.startsWith("image/"))) throw new UploadError(opts?.audioOnly ? t("Nur MP3, OGG oder WAV erlaubt.") : opts?.applicationOnly ? t("„{0}“: Dateityp nicht erlaubt.", file.name) : t("Dateityp nicht erlaubt."));
  const buf = Buffer.from(await file.arrayBuffer());
  if (!magicOk(mime, buf)) throw new UploadError(opts?.applicationOnly ? t("„{0}“: Dateiinhalt passt nicht zum Dateityp.", file.name) : t("Dateiinhalt passt nicht zum Dateityp."));

  const now = new Date();
  const rel = path.posix.join(String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"), `${randomToken(18)}.${ext}`);
  const abs = path.join(/* turbopackIgnore: true */ UPLOAD_ROOT, rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, buf, { flag: "wx" });
  const filename = file.name.replace(/[^\w.\- äöüÄÖÜß()]/g, "_").slice(0, 160) || `datei.${ext}`;
  return { storagePath: rel, mimeType: mime, size: file.size, filename };
}

export function storedFilePath(rel: string) {
  return safeAbs(rel);
}

function safeAbs(rel: string) {
  const abs = path.resolve(/* turbopackIgnore: true */ UPLOAD_ROOT, rel);
  if (!abs.startsWith(UPLOAD_ROOT + path.sep)) throw new UploadError(t("Ungültiger Pfad"));
  return abs;
}

export async function readStoredFile(rel: string) {
  return readFile(/* turbopackIgnore: true */ safeAbs(rel));
}

export async function deleteStoredFile(rel: string | null | undefined) {
  if (!rel) return;
  await unlink(safeAbs(rel)).catch(() => {});
}
