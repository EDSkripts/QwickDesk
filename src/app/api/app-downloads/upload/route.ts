import { markRequestTenant } from "@/lib/server/db";
import { t } from "@/lib/i18n";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, hasPerm } from "@/lib/auth/dal";
import { rateLimit } from "@/lib/server/rate-limit";
import { recordEvent } from "@/lib/server/events";
import { APP_PLATFORMS, isWipPlatform } from "@/lib/app-platforms";
import { AppUploadError, appendChunk, CHUNK_BYTES, finishUpload, isPlatform, newUploadId } from "@/lib/server/app-downloads";

/**
 * Upload einer App-Installationsdatei in Teilen (je max. 8 MB), damit auch große Desktop-Installer
 * an Body-Limits von Proxy/Webserver vorbeikommen. Nur mit Recht „Einstellungen bearbeiten“.
 *
 * Header: x-platform, x-filename (URI-kodiert), x-version, x-chunk-index, x-chunk-total, x-upload-id (ab Teil 2)
 * Body:   rohe Bytes des Teils
 */
export async function POST(req: NextRequest) {
  markRequestTenant(null); // öffentlich: immer Hauptdatenbank
  // CSRF: nur aus dem eigenen Dashboard
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || new URL(origin).host !== host) return NextResponse.json({ error: t("Ungültige Herkunft") }, { status: 403 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  if (!hasPerm(user, "settings.manage")) return NextResponse.json({ error: t("Keine Berechtigung") }, { status: 403 });
  const rl = await rateLimit(`app-upload:${user.id}`, 400, 3600);
  if (!rl.ok) return NextResponse.json({ error: t("Zu viele Uploads – bitte später erneut versuchen.") }, { status: 429 });

  const platform = req.headers.get("x-platform") ?? "";
  const index = Number(req.headers.get("x-chunk-index"));
  const total = Number(req.headers.get("x-chunk-total"));
  const version = (req.headers.get("x-version") ?? "").trim().slice(0, 40);
  let filename = "";
  try {
    filename = decodeURIComponent(req.headers.get("x-filename") ?? "");
  } catch {
    /* unten abgefangen */
  }
  if (!isPlatform(platform)) return NextResponse.json({ error: t("Unbekannte Plattform") }, { status: 400 });
  if (isWipPlatform(platform)) return NextResponse.json({ error: t("Diese App ist noch in Arbeit – Upload gesperrt.") }, { status: 400 });
  if (!Number.isInteger(index) || !Number.isInteger(total) || index < 0 || total < 1 || index >= total || total > 1000)
    return NextResponse.json({ error: t("Ungültige Teilangaben") }, { status: 400 });
  if (!filename || !version) return NextResponse.json({ error: t("Dateiname und Version sind erforderlich") }, { status: 400 });

  const uploadId = index === 0 ? newUploadId() : (req.headers.get("x-upload-id") ?? "");
  try {
    const body = new Uint8Array(await req.arrayBuffer());
    if (index < total - 1 && body.byteLength !== CHUNK_BYTES) throw new AppUploadError(t("Unvollständiger Upload-Teil"));
    await appendChunk(uploadId, index, body);
    if (index < total - 1) return NextResponse.json({ uploadId, received: index + 1 });

    const rel = await finishUpload({ uploadId, platform, filename, version, uploadedBy: user.displayName });
    await recordEvent({
      type: "app_release_uploaded",
      category: "system",
      module: "Apps & Downloads",
      actor: { id: user.id, label: user.displayName },
      source: "WEB",
      summary: t("{0}-App {1} bereitgestellt", APP_PLATFORMS[platform].label, rel.version),
      fields: [
        { name: t("Plattform"), value: APP_PLATFORMS[platform].label, inline: true },
        { name: "Version", value: rel.version, inline: true },
        { name: t("Größe"), value: `${(rel.size / 1024 / 1024).toFixed(1)} MB`, inline: true },
      ],
      audit: { action: "app_release_upload", entityType: "AppRelease", entityId: platform, newValue: { version: rel.version, size: rel.size, sha256: rel.sha256 } },
    });
    return NextResponse.json({ done: true, release: rel });
  } catch (e) {
    if (e instanceof AppUploadError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
