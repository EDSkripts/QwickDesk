import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/dal";
import { isPlatformAdmin } from "@/lib/server/features";
import { rateLimit } from "@/lib/server/rate-limit";
import { storeFile, UploadError } from "@/lib/server/storage";

/** Upload eines Partner-Logos – nur das QwickDesk-Team. Gibt den Logo-Wert „upload:<Pfad>“ zurück. */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || new URL(origin).host !== host) return NextResponse.json({ error: t("Ungültige Herkunft") }, { status: 403 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  if (!(await isPlatformAdmin(user.id))) return NextResponse.json({ error: t("Nur das QwickDesk-Team") }, { status: 403 });
  const rl = await rateLimit(`partner-logo:${user.id}`, 20, 600);
  if (!rl.ok) return NextResponse.json({ error: t("Zu viele Uploads – bitte später erneut versuchen.") }, { status: 429 });

  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: t("Keine Datei") }, { status: 400 });
  if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) return NextResponse.json({ error: t("Nur PNG, JPG, WebP oder GIF.") }, { status: 400 });
  try {
    const stored = await storeFile(file, { imagesOnly: true, maxBytes: 3 * 1024 * 1024 });
    return NextResponse.json({ logo: `upload:${stored.storagePath}` });
  } catch (e) {
    if (e instanceof UploadError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
