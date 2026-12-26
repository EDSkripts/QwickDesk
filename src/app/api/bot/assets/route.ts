import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { getCurrentUser, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/rate-limit";
import { storeFile, UploadError } from "@/lib/server/storage";
import { recordEvent } from "@/lib/server/events";

/**
 * Upload von Bot-Dateien: Bilder (Panel-Banner, Begrüßungsbild) und Audio (Warteraum-Musik).
 * Nur mit „bot.configure“. Prüft Origin (CSRF), Rate Limit, Dateityp und Dateiinhalt.
 */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || new URL(origin).host !== host) return NextResponse.json({ error: t("Ungültige Herkunft") }, { status: 403 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  if (!hasPerm(user, "bot.configure")) return NextResponse.json({ error: t("Keine Berechtigung") }, { status: 403 });
  const rl = await rateLimit(`bot-asset:${user.id}`, 30, 600);
  if (!rl.ok) return NextResponse.json({ error: t("Zu viele Uploads – bitte später erneut versuchen.") }, { status: 429 });

  const form = await req.formData();
  const file = form.get("file");
  const k = form.get("kind");
  const kind = k === "audio" || k === "music" ? k : "image";
  if (!(file instanceof File)) return NextResponse.json({ error: t("Keine Datei") }, { status: 400 });

  try {
    const stored = await storeFile(file, kind !== "image" ? { audioOnly: true, maxBytes: 25 * 1024 * 1024 } : { imagesOnly: true, maxBytes: 8 * 1024 * 1024 });
    const asset = await db.botAsset.create({
      data: { kind, name: stored.filename, mime: stored.mimeType, size: stored.size, storagePath: stored.storagePath, uploadedById: user.id },
    });
    await recordEvent({
      type: "bot_asset_uploaded", category: "bot", module: "Bot-Einstellungen", actor: { id: user.id, label: user.displayName }, source: "WEB", report: false,
      summary: t("{0} „{1}“ für den Bot hochgeladen", kind === "music" ? t("Musiktitel") : kind === "audio" ? t("Audiodatei") : t("Bild"), stored.filename),
      audit: { action: "upload", entityType: "BotAsset", entityId: asset.id, newValue: { name: stored.filename, size: stored.size, kind } },
    });
    return NextResponse.json({ id: asset.id, name: asset.name, kind: asset.kind, size: asset.size });
  } catch (e) {
    if (e instanceof UploadError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
