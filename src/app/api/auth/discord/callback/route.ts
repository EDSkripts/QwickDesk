import { NextResponse, type NextRequest } from "next/server";
import { t } from "@/lib/i18n";
import { cookies } from "next/headers";
import { mainDb as db, markRequestTenant, TENANT_COOKIE } from "@/lib/server/db";
import { safeEqual } from "@/lib/server/crypto";
import { recordEvent } from "@/lib/server/events";
import { createSession, requestMeta } from "@/lib/auth/session";
import { getCurrentUser } from "@/lib/auth/dal";
import { OAUTH_STATE_COOKIE, fetchDiscordUser, oauthConfig } from "@/lib/auth/discord-oauth";
import { signupOpen } from "@/lib/server/access-control";
import { saveUserGuilds, serverAdminRoleId } from "@/lib/server/guilds";
import { randomToken } from "@/lib/server/crypto";

export async function GET(req: NextRequest) {
  const cfg = oauthConfig();
  const to = (path: string) => NextResponse.redirect(new URL(path, cfg?.appUrl ?? req.url));
  if (!cfg) return to("/login?error=oauth_failed");

  const jar = await cookies();
  // Discord-Anmeldung/-Verknüpfung immer auf der Hauptdatenbank; Server-Auswahl zurücksetzen
  markRequestTenant(null);
  jar.delete(TENANT_COOKIE);
  const stored = jar.get(OAUTH_STATE_COOKIE)?.value ?? "";
  jar.delete({ name: OAUTH_STATE_COOKIE, path: "/api/auth/discord" });
  const [expected, mode] = stored.split(".");
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const code = req.nextUrl.searchParams.get("code");
  if (!expected || !state || !safeEqual(expected, state)) return to(mode === "link" ? "/profile" : "/login?error=oauth_state");
  if (!code) return to(mode === "link" ? "/profile" : "/login?error=oauth_failed");

  let discord: Awaited<ReturnType<typeof fetchDiscordUser>>;
  try {
    discord = await fetchDiscordUser(code);
  } catch (e) {
    await recordEvent({ type: "oauth_failed", category: "security", module: "Anmeldung", actor: { label: t("Unbekannt") }, source: "WEB", severity: "WARNING", report: false, summary: t("Discord-OAuth fehlgeschlagen: {0}", e instanceof Error ? e.message : t("Fehler")) });
    return to(mode === "link" ? "/profile" : "/login?error=oauth_failed");
  }
  const meta = await requestMeta();

  if (mode === "link") {
    const user = await getCurrentUser();
    if (!user) return to("/login");
    const taken = await db.user.findFirst({ where: { discordId: discord.id, id: { not: user.id } }, select: { id: true } });
    if (taken) return to("/profile?discord=taken");
    await db.user.update({ where: { id: user.id }, data: { discordId: discord.id, discordName: discord.name } });
    if (discord.guilds) await saveUserGuilds(user.id, discord.guilds);
    await recordEvent({ type: "discord_linked", category: "security", module: "Anmeldung", actor: { id: user.id, label: user.displayName }, source: "WEB", summary: t("{0} hat ein Discord-Konto verknüpft", user.displayName), audit: { action: "discord_link", entityType: "User", entityId: user.id, targetUserId: user.id, ip: meta.ip } });
    return to("/profile?discord=linked");
  }

  let user = await db.user.findUnique({ where: { discordId: discord.id } });
  let isNew = false;
  if (!user && (await signupOpen())) {
    // Öffentlicher Betrieb: Konto automatisch anlegen (ohne Passwort, ohne Team-Rechte)
    const base = discord.username.toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 24) || "nutzer";
    let username = base;
    for (let i = 0; await db.user.findUnique({ where: { username }, select: { id: true } }); i++) username = `${base}${i + 2}`;
    user = await db.user.create({
      data: { username, email: `${discord.id}.${randomToken(4)}@discord.invalid`, discordId: discord.id, discordName: discord.name, roleId: await serverAdminRoleId() },
    });
    isNew = true;
    await recordEvent({ type: "user_signup", category: "security", module: "Anmeldung", actor: { id: user.id, label: discord.name }, source: "WEB", report: false, summary: t("Neues Konto über Discord: {0}", discord.name), audit: { action: "create", entityType: "User", entityId: user.id, ip: meta.ip } });
  }
  if (!user) {
    await recordEvent({ type: "oauth_unlinked", category: "security", module: "Anmeldung", actor: { label: discord.name }, source: "WEB", severity: "WARNING", report: false, summary: t("Discord-Anmeldung ohne verknüpftes Konto"), audit: { action: "login_failed", ip: meta.ip } });
    return to(process.env.DISCORD_SIGNUP_ENABLED === "true" ? "/login?error=signup_closed" : "/login?error=oauth_unlinked");
  }
  if (user.status !== "ACTIVE" || !user.loginEnabled || (user.lockedUntil && user.lockedUntil > new Date())) return to("/login?error=oauth_disabled");

  await createSession(user.id, false);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLogins: 0, discordName: discord.name } });
  if (discord.guilds) await saveUserGuilds(user.id, discord.guilds);
  await recordEvent({ type: "login", category: "security", module: "Anmeldung", actor: { id: user.id, label: user.username }, source: "WEB", report: false, summary: t("{0} hat sich per Discord angemeldet", user.username), audit: { action: "login", entityType: "User", entityId: user.id, ip: meta.ip } });
  const hasDashboard = await db.rolePermission.findFirst({ where: { roleId: user.roleId, permissionKey: "dashboard.view" }, select: { roleId: true } });
  return to(isNew || !hasDashboard ? "/servers" : "/dashboard");
}
