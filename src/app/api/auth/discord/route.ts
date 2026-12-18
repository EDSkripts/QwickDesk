import { markRequestTenant } from "@/lib/server/db";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { randomToken } from "@/lib/server/crypto";
import { rateLimit } from "@/lib/server/rate-limit";
import { OAUTH_STATE_COOKIE, oauthConfig } from "@/lib/auth/discord-oauth";

/** Startet Discord-OAuth2 (Login oder Konto-Verknüpfung) mit CSRF-geschütztem state-Parameter. */
export async function GET(req: NextRequest) {
  markRequestTenant(null); // öffentlich: immer Hauptdatenbank
  const cfg = oauthConfig();
  if (!cfg) return NextResponse.redirect(new URL("/login?error=oauth_failed", req.url));
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim();
  if (!(await rateLimit(`oauth:${ip}`, 20, 600)).ok) return NextResponse.redirect(new URL("/login?error=oauth_failed", req.url));

  const mode = req.nextUrl.searchParams.get("mode") === "link" ? "link" : "login";
  const state = randomToken(24);
  (await cookies()).set(OAUTH_STATE_COOKIE, `${state}.${mode}`, {
    httpOnly: true, sameSite: "lax", secure: cfg.appUrl.startsWith("https://"), path: "/api/auth/discord", maxAge: 600,
  });
  const url = new URL("https://discord.com/oauth2/authorize");
  url.search = new URLSearchParams({ client_id: cfg.clientId, response_type: "code", redirect_uri: cfg.redirectUri, scope: "identify guilds", state, prompt: "none" }).toString();
  return NextResponse.redirect(url);
}
