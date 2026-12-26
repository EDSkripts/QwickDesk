import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/rate-limit";
import { deleteStoredFile, storeFile, UploadError } from "@/lib/server/storage";

/** Eigenes Profilbild hochladen (nur Bilder, max. 2 MB). */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || new URL(origin).host !== host) return NextResponse.json({ error: t("Ungültige Herkunft") }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  const rl = await rateLimit(`avatar:${user.id}`, 10, 3600);
  if (!rl.ok) return NextResponse.json({ error: t("Zu viele Uploads") }, { status: 429 });
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: t("Keine Datei") }, { status: 400 });
  try {
    const stored = await storeFile(file, { imagesOnly: true, maxBytes: 2 * 1024 * 1024 });
    const prev = await db.user.findUnique({ where: { id: user.id }, select: { avatarPath: true } });
    await db.user.update({ where: { id: user.id }, data: { avatarPath: stored.storagePath } });
    await deleteStoredFile(prev?.avatarPath).catch(() => undefined);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof UploadError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
