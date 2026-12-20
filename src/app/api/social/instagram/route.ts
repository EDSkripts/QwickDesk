import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser, hasPerm } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { randomToken } from "@/lib/server/crypto";
import { instagramConfig } from "@/lib/server/social-api";

const STATE_COOKIE = "nexora_instagram_state";

/** Startet „Mit Instagram verbinden“ für einen gespeicherten Instagram-Feed (nur mit Recht bot.configure). */
export async function GET(req: NextRequest) {
  const base = process.env.APP_URL ?? req.url;
  const back = (q: string) => NextResponse.redirect(new URL(`/bot/social?${q}`, base));
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/login", base));
  if (!hasPerm(user, "bot.configure")) return NextResponse.redirect(new URL("/forbidden", base));
  const cfg = await instagramConfig();
  if (!cfg) return back("instagram=not_configured");
  const feedId = req.nextUrl.searchParams.get("feed") ?? "";
  const feed = await db.socialFeed.findUnique({ where: { id: feedId }, select: { platform: true } });
  if (feed?.platform !== "INSTAGRAM") return back("instagram=failed");

  const state = randomToken(24);
  (await cookies()).set(STATE_COOKIE, `${state}.${feedId}`, {
    httpOnly: true, sameSite: "lax", secure: cfg.redirectUri.startsWith("https://"), path: "/api/social/instagram", maxAge: 600,
  });
  const url = new URL("https://www.instagram.com/oauth/authorize");
  url.search = new URLSearchParams({ client_id: cfg.appId, redirect_uri: cfg.redirectUri, response_type: "code", scope: "instagram_business_basic", state }).toString();
  return NextResponse.redirect(url);
}
