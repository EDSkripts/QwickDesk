import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";

export const dynamic = "force-dynamic";

/**
 * Neue, ungelesene Benachrichtigungen des angemeldeten Benutzers seit `after` (ISO-Zeit).
 * Grundlage für Ton und Systembenachrichtigung in Browser und Apps – auch wenn das Fenster im Hintergrund ist.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  const afterRaw = req.nextUrl.searchParams.get("after");
  const after = afterRaw && !Number.isNaN(Date.parse(afterRaw)) ? new Date(afterRaw) : new Date();
  const [items, unread] = await Promise.all([
    db.notification.findMany({
      where: { userId: user.id, readAt: null, createdAt: { gt: after } },
      orderBy: { createdAt: "asc" },
      take: 10,
      select: { id: true, title: true, body: true, link: true, createdAt: true },
    }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  return NextResponse.json({ items, unread, now: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
