import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/rate-limit";
import { fcmEnabled, getVapid, pushToUser } from "@/lib/server/push";

export const dynamic = "force-dynamic";

const sameOrigin = (req: NextRequest) => {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return !!origin && new URL(origin).host === host;
};

/** Konfiguration für den Client: öffentlicher VAPID-Schlüssel, ob Android-Push (FCM) aktiv ist, Anzahl Geräte */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  const [vapid, devices] = await Promise.all([getVapid(), db.pushSubscription.count({ where: { userId: user.id } })]);
  return NextResponse.json({ publicKey: vapid.publicKey, fcm: fcmEnabled(), devices }, { headers: { "Cache-Control": "no-store" } });
}

const subscribeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("WEB"),
    endpoint: z.string().url().max(768).startsWith("https://"),
    keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
  }),
  z.object({ kind: z.literal("FCM"), token: z.string().min(20).max(700) }),
]);

/** Gerät für Push anmelden (ein Endpunkt gehört immer nur dem zuletzt angemeldeten Benutzer). */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: t("Ungültige Herkunft") }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  const rl = await rateLimit(`push-sub:${user.id}`, 30, 3600);
  if (!rl.ok) return NextResponse.json({ error: t("Zu viele Anfragen") }, { status: 429 });

  const parsed = subscribeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: t("Ungültiges Push-Abo") }, { status: 400 });
  const d = parsed.data;
  const endpoint = d.kind === "WEB" ? d.endpoint : d.token;
  const data = {
    userId: user.id,
    kind: d.kind,
    p256dh: d.kind === "WEB" ? d.keys.p256dh : null,
    auth: d.kind === "WEB" ? d.keys.auth : null,
    userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
    failures: 0,
  };
  await db.pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...data }, update: data });
  return NextResponse.json({ ok: true });
}

/** Gerät abmelden */
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: t("Ungültige Herkunft") }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { endpoint?: string } | null;
  if (!body?.endpoint) return NextResponse.json({ error: t("Endpunkt fehlt") }, { status: 400 });
  await db.pushSubscription.deleteMany({ where: { endpoint: body.endpoint, userId: user.id } });
  return NextResponse.json({ ok: true });
}

/** Test-Push an alle eigenen Geräte: PUT /api/push */
export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: t("Ungültige Herkunft") }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: t("Nicht angemeldet") }, { status: 401 });
  const rl = await rateLimit(`push-test:${user.id}`, 10, 600);
  if (!rl.ok) return NextResponse.json({ error: t("Zu viele Test-Benachrichtigungen") }, { status: 429 });
  const res = await pushToUser(user.id, { id: `test-${Date.now()}`, title: t("Test-Benachrichtigung"), body: t("Push funktioniert auf diesem Gerät."), link: "/notifications" });
  return NextResponse.json(res);
}
