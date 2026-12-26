import { createReadStream } from "node:fs";
import { t } from "@/lib/i18n";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { APP_PLATFORMS, isWipPlatform } from "@/lib/app-platforms";
import { isPlatform, listReleases, releasePath } from "@/lib/server/app-downloads";
import { installTokenUser } from "@/lib/server/install-access";

/**
 * Liefert die aktuelle Installationsdatei einer Plattform aus – für angemeldete Benutzer oder mit
 * gültigem Installations-Link aus dem QR-Code (`?t=`, 30 Min., nur für aktive Konten).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ platform: string }> }) {
  const user = await getCurrentUser();
  if (!user && !(await installTokenUser(req.nextUrl.searchParams.get("t")))) {
    return NextResponse.json({ error: t("Nicht angemeldet oder Link abgelaufen") }, { status: 401 });
  }
  const { platform } = await params;
  if (!isPlatform(platform)) return NextResponse.json({ error: t("Unbekannte Plattform") }, { status: 404 });
  if (isWipPlatform(platform)) return NextResponse.json({ error: t("Diese App ist noch in Arbeit.") }, { status: 404 });

  const rel = (await listReleases())[platform];
  if (!rel) return NextResponse.json({ error: t("Für diese Plattform ist noch keine App hochgeladen.") }, { status: 404 });
  const file = releasePath(rel);
  const info = await stat(file).catch(() => null);
  if (!info) return NextResponse.json({ error: t("Datei nicht gefunden") }, { status: 404 });

  const stream = Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>;
  return new Response(stream, {
    headers: {
      "Content-Type": APP_PLATFORMS[platform].mime,
      "Content-Length": String(info.size),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(rel.filename)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
