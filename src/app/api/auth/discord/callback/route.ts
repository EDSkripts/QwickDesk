import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/server/db";
import { safeEqual } from "@/lib/server/crypto";
import { recordEvent } from "@/lib/server/events";
import { createSession, requestMeta } from "@/lib/auth/session";
import { getCurrentUser } from "@/lib/auth/dal";
import { OAUTH_STATE_COOKIE, fetchDiscordUser, oauthConfig } from "@/lib/auth/discord-oauth";

export async function GET(req: NextRequest) {
  const cfg = oauthConfig();
  const to = (path: string) => NextResponse.redirect(new URL(path, cfg?.appUrl ?? req.url));
  if (!cfg) return to("/login?error=oauth_failed");

  const jar = await cookies();
  const stored = jar.get(OAUTH_STATE_COOKIE)?.value ?? "";
  jar.delete({ name: OAUTH_STATE_COOKIE, path: "/api/auth/discord" });
  const [expected, mode] = stored.split(".");
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const code = req.nextUrl.searchParams.get("code");
  if (!expected || !state || !safeEqual(expected, state)) return to(mode === "link" ? "/profile" : "/login?error=oauth_state");
  if (!code) return to(mode === "link" ? "/profile" : "/login?error=oauth_failed");

  let discord: { id: string; name: string };
  try {
    discord = await fetchDiscordUser(code);
  } catch (e) {
    await recordEvent({ type: "oauth_failed", category: "security", module: "Anmeldung", actor: { label: "Unbekannt" }, source: "WEB", severity: "WARNING", report: false, summary: `Discord-OAuth fehlgeschlagen: ${e instanceof Error ? e.message : "Fehler"}` });
    return to(mode === "link" ? "/profile" : "/login?error=oauth_failed");
  }
  const meta = await requestMeta();

  if (mode === "link") {
    const user = await getCurrentUser();
    if (!user) return to("/login");
    const taken = await db.user.findFirst({ where: { discordId: discord.id, id: { not: user.id } }, select: { id: true } });
    if (taken) return to("/profile?discord=taken");
    await db.user.update({ where: { id: user.id }, data: { discordId: discord.id, discordName: discord.name } });
    await recordEvent({ type: "discord_linked", category: "security", module: "Anmeldung", actor: { id: user.id, label: user.displayName }, source: "WEB", summary: `${user.displayName} hat ein Discord-Konto verknüpft`, audit: { action: "discord_link", entityType: "User", entityId: user.id, targetUserId: user.id, ip: meta.ip } });
    return to("/profile?discord=linked");
  }

  const user = await db.user.findUnique({ where: { discordId: discord.id } });
  if (!user) {
    await recordEvent({ type: "oauth_unlinked", category: "security", module: "Anmeldung", actor: { label: discord.name }, source: "WEB", severity: "WARNING", report: false, summary: "Discord-Anmeldung ohne verknüpftes Konto", audit: { action: "login_failed", ip: meta.ip } });
    return to("/login?error=oauth_unlinked");
  }
  if (user.status !== "ACTIVE" || !user.loginEnabled || (user.lockedUntil && user.lockedUntil > new Date())) return to("/login?error=oauth_disabled");

  await createSession(user.id, false);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLogins: 0, discordName: discord.name } });
  await recordEvent({ type: "login", category: "security", module: "Anmeldung", actor: { id: user.id, label: user.username }, source: "WEB", report: false, summary: `${user.username} hat sich per Discord angemeldet`, audit: { action: "login", entityType: "User", entityId: user.id, ip: meta.ip } });
  return to("/dashboard");
}
