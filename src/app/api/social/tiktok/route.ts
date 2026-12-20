import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { randomToken } from "@/lib/server/crypto";
import { tiktokConfig } from "@/lib/server/social-api";

const TIKTOK_STATE_COOKIE = "nexora_tiktok_state";

/** Startet „Mit TikTok verbinden“ für einen gespeicherten TikTok-Feed (nur mit Recht bot.configure). */
export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(new URL(`/bot/social?${q}`, process.env.APP_URL ?? req.url));
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", process.env.APP_URL ?? req.url));
  if (!hasPerm(user, "bot.configure")) return NextResponse.redirect(new URL("/forbidden", process.env.APP_URL ?? req.url));
  const cfg = await tiktokConfig();
  if (!cfg) return back("tiktok=not_configured");
  const feedId = req.nextUrl.searchParams.get("feed") ?? "";
  const feed = await db.socialFeed.findUnique({ where: { id: feedId }, select: { platform: true } });
  if (feed?.platform !== "TIKTOK") return back("tiktok=failed");

  const state = randomToken(24);
  (await cookies()).set(TIKTOK_STATE_COOKIE, `${state}.${feedId}`, {
    httpOnly: true, sameSite: "lax", secure: cfg.redirectUri.startsWith("https://"), path: "/api/social/tiktok", maxAge: 600,
  });
  const url = new URL("https://www.tiktok.com/v2/auth/authorize/");
  url.search = new URLSearchParams({ client_key: cfg.clientKey, response_type: "code", scope: "user.info.basic,video.list", redirect_uri: cfg.redirectUri, state }).toString();
  return NextResponse.redirect(url);
}
