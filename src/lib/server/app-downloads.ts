import "server-only";
import { t } from "@/lib/i18n";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { appendFile, mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { UPLOAD_ROOT } from "./storage";
import { APP_PLATFORMS, type AppPlatform, type AppRelease } from "@/lib/app-platforms";

/**
 * Ablage der App-Installationsdateien (Android-APK, Windows-Installer, macOS-DMG, Linux-AppImage).
 * Liegt außerhalb von /public (Standard: neben dem Upload-Ordner, übersteht Deployments) und wird
 * nur an angemeldete Benutzer ausgeliefert. Metadaten stehen in `releases.json` im selben Ordner.
 */
// turbopackIgnore: Pfad ist erst zur Laufzeit bekannt – sonst würde der Build das ganze Projekt ins Deploy-Paket aufnehmen
export const DOWNLOAD_ROOT = path.resolve(/* turbopackIgnore: true */ process.env.APP_DOWNLOAD_DIR ?? path.join(/* turbopackIgnore: true */ UPLOAD_ROOT, "..", "app-downloads"));
const META = path.join(DOWNLOAD_ROOT, "releases.json");
const TMP = path.join(DOWNLOAD_ROOT, ".tmp");
export const MAX_APP_BYTES = Number(process.env.MAX_APP_UPLOAD_MB ?? 400) * 1024 * 1024;
export const CHUNK_BYTES = 8 * 1024 * 1024;

export class AppUploadError extends Error {}

export async function listReleases(): Promise<Partial<Record<AppPlatform, AppRelease>>> {
  try {
    return JSON.parse(await readFile(META, "utf8"));
  } catch {
    return {};
  }
}

async function saveReleases(all: Partial<Record<AppPlatform, AppRelease>>) {
  await mkdir(DOWNLOAD_ROOT, { recursive: true });
  const tmp = `${META}.${randomBytes(4).toString("hex")}`;
  await writeFile(tmp, JSON.stringify(all, null, 2));
  await rename(tmp, META);
}

export function isPlatform(v: string): v is AppPlatform {
  return Object.prototype.hasOwnProperty.call(APP_PLATFORMS, v);
}

/** Upload-ID: nur Hex, damit kein Pfad konstruiert werden kann */
export function newUploadId() {
  return randomBytes(12).toString("hex");
}
const tmpFile = (uploadId: string) => {
  if (!/^[a-f0-9]{24}$/.test(uploadId)) throw new AppUploadError(t("Ungültige Upload-ID"));
  return path.join(TMP, uploadId);
};

/** Hängt einen Teil an. Teile müssen in Reihenfolge kommen (index = bisherige Größe / CHUNK_BYTES). */
export async function appendChunk(uploadId: string, index: number, data: Uint8Array) {
  if (data.byteLength > CHUNK_BYTES) throw new AppUploadError(t("Teil zu groß"));
  await mkdir(TMP, { recursive: true });
  const file = tmpFile(uploadId);
  const size = index === 0 ? 0 : await stat(file).then((s) => s.size).catch(() => -1);
  if (index === 0) await rm(file, { force: true });
  else if (size !== index * CHUNK_BYTES) throw new AppUploadError(t("Upload-Teile in falscher Reihenfolge – bitte neu starten"));
  if (size + data.byteLength > MAX_APP_BYTES) {
    await rm(file, { force: true });
    throw new AppUploadError(t("Datei größer als {0} MB", Math.round(MAX_APP_BYTES / 1024 / 1024)));
  }
  await appendFile(file, data);
}

async function readHead(file: string, bytes: number, fromEnd = false) {
  const fh = await open(file, "r");
  try {
    const { size } = await fh.stat();
    const buf = Buffer.alloc(Math.min(bytes, size));
    await fh.read(buf, 0, buf.length, fromEnd ? size - buf.length : 0);
    return buf;
  } finally {
    await fh.close();
  }
}

/** Prüft Dateityp anhand des Inhalts (nicht nur der Endung). */
async function verifyContent(platform: AppPlatform, file: string) {
  const head = await readHead(file, 4);
  const ok = {
    android: () => head[0] === 0x50 && head[1] === 0x4b, // APK = ZIP
    windows: () => head[0] === 0x4d && head[1] === 0x5a, // MZ (PE)
    linux: () => head[0] === 0x7f && head.subarray(1, 4).toString() === "ELF",
    macos: async () => (await readHead(file, 512, true)).subarray(0, 4).toString() === "koly", // UDIF-Trailer
  }[platform];
  if (!(await ok())) throw new AppUploadError(t("Die Datei ist kein gültiges {0}.", APP_PLATFORMS[platform].fileLabel));
}

/** Schließt einen Upload ab: Typ prüfen, Prüfsumme bilden, alte Version ersetzen. */
export async function finishUpload(opts: { uploadId: string; platform: AppPlatform; filename: string; version: string; uploadedBy: string }) {
  const def = APP_PLATFORMS[opts.platform];
  const src = tmpFile(opts.uploadId);
  try {
    const ext = path.extname(opts.filename).toLowerCase();
    if (ext !== def.ext.toLowerCase()) throw new AppUploadError(t("Erwartet wird eine {0}-Datei.", def.ext));
    await verifyContent(opts.platform, src);

    const hash = createHash("sha256");
    await new Promise<void>((resolve, reject) =>
      createReadStream(src).on("data", (c) => hash.update(c)).on("end", () => resolve()).on("error", reject),
    );
    const { size } = await stat(src);
    const storedName = `${opts.platform}-${Date.now()}${def.ext}`;
    await rename(src, path.join(DOWNLOAD_ROOT, storedName));

    const all = await listReleases();
    const previous = all[opts.platform];
    all[opts.platform] = {
      platform: opts.platform,
      storedName,
      filename: safeDownloadName(opts.filename, def.ext),
      version: opts.version,
      size,
      sha256: hash.digest("hex"),
      uploadedAt: new Date().toISOString(),
      uploadedBy: opts.uploadedBy,
    };
    await saveReleases(all);
    if (previous) await rm(path.join(DOWNLOAD_ROOT, path.basename(previous.storedName)), { force: true });
    return all[opts.platform]!;
  } finally {
    await rm(src, { force: true });
  }
}

export async function removeRelease(platform: AppPlatform) {
  const all = await listReleases();
  const rel = all[platform];
  if (!rel) return null;
  delete all[platform];
  await saveReleases(all);
  await rm(path.join(DOWNLOAD_ROOT, path.basename(rel.storedName)), { force: true });
  return rel;
}

export function releasePath(rel: AppRelease) {
  return path.join(DOWNLOAD_ROOT, path.basename(rel.storedName));
}

function safeDownloadName(name: string, ext: string) {
  const base = path.basename(name, path.extname(name)).replace(/[^\w.\- ]+/g, "").trim().slice(0, 80) || "QwickDesk";
  return `${base}${ext}`;
}
