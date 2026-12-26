import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { getCurrentUser, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { readStoredFile } from "@/lib/server/storage";

/** Auslieferung von Bot-Dateien (Vorschau/Abspielen im Dashboard) – nur mit „bot.configure“. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  if (!hasPerm(user, "bot.configure")) return NextResponse.json({ error: t("Keine Berechtigung") }, { status: 403 });
  const { id } = await params;
  const asset = await db.botAsset.findUnique({ where: { id } });
  if (!asset) return NextResponse.json({ error: t("Nicht gefunden") }, { status: 404 });
  const data = await readStoredFile(asset.storagePath).catch(() => null);
  if (!data) return NextResponse.json({ error: t("Datei nicht verfügbar") }, { status: 404 });
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": asset.mime,
      "Content-Length": String(data.length),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(asset.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; sandbox",
      "Cache-Control": "private, max-age=300",
    },
  });
}
