import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { cookies } from "next/headers";
import { actorOf, getCurrentUser, hasPerm } from "@/lib/auth/dal";
import { safeEqual } from "@/lib/server/crypto";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { connectInstagram } from "@/lib/server/social-api";

const STATE_COOKIE = "nexora_instagram_state";

/** Rücksprung von Instagram: state prüfen, Code gegen Schlüssel tauschen, verschlüsselt am Feed speichern. */
export async function GET(req: NextRequest) {
  const base = process.env.APP_URL ?? req.url;
  const back = (q: string) => NextResponse.redirect(new URL(`/bot/social?${q}`, base));
  const jar = await cookies();
  const stored = jar.get(STATE_COOKIE)?.value ?? "";
  jar.delete({ name: STATE_COOKIE, path: "/api/social/instagram" });
  const [expected, feedId] = stored.split(".");
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const code = req.nextUrl.searchParams.get("code");

  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", base));
  if (!hasPerm(user, "bot.configure")) return NextResponse.redirect(new URL("/forbidden", base));
  if (!expected || !feedId || !state || !safeEqual(expected, state)) return back("instagram=failed");
  if (!code) return back("instagram=denied");

  try {
    const account = await connectInstagram(feedId, code);
    await recordEvent({ type: "social_instagram_connected", category: "bot", module: "Social Media", actor: actorOf(user), source: "WEB", report: false, summary: t("Instagram-Konto{0} verbunden", account ? ` „${account}“` : ""), audit: { action: "update", entityType: "SocialFeed", entityId: feedId } });
    await enqueueDiscord("social.check", { feedId }, `social-check:${feedId}:${Math.floor(Date.now() / 5_000)}`);
    return back("instagram=connected");
  } catch (e) {
    await recordEvent({ type: "social_instagram_failed", category: "bot", module: "Social Media", actor: actorOf(user), source: "WEB", severity: "WARNING", report: false, summary: t("Instagram-Verbindung fehlgeschlagen: {0}", e instanceof Error ? e.message.slice(0, 200) : t("Fehler")) });
    return back("instagram=failed");
  }
}
