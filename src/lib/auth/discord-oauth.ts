import "server-only";
import { t } from "@/lib/i18n";
import { canManageGuild } from "@/lib/discord-guilds";

export const OAUTH_STATE_COOKIE = "nexora_oauth_state";

export function oauthConfig() {
  const enabled = process.env.DISCORD_OAUTH_ENABLED === "true";
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  if (!enabled || !clientId || !clientSecret) return null;
  return { clientId, clientSecret, redirectUri: `${appUrl}/api/auth/discord/callback`, appUrl };
}

export type DiscordGuildAccess = { id: string; name: string; iconHash: string | null; isOwner: boolean; canManage: boolean };

export { canManageGuild };

/** Neue Konten per Discord-Anmeldung erlauben (öffentlicher Betrieb). */
export function signupEnabled() {
  return process.env.DISCORD_SIGNUP_ENABLED === "true";
}

/** Code gegen Token tauschen, Discord-Benutzer und seine Server laden (Scopes „identify guilds“). */
export async function fetchDiscordUser(code: string) {
  const cfg = oauthConfig();
  if (!cfg) throw new Error(t("OAuth nicht konfiguriert"));
  const tokenRes = await fetch("https://discord.com/api/v10/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: "authorization_code", code, redirect_uri: cfg.redirectUri }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!tokenRes.ok) throw new Error(t("Token-Austausch fehlgeschlagen ({0})", tokenRes.status));
  const { access_token } = (await tokenRes.json()) as { access_token: string };
  const userRes = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${access_token}` }, signal: AbortSignal.timeout(10_000) });
  if (!userRes.ok) throw new Error(t("Discord-Benutzer konnte nicht geladen werden ({0})", userRes.status));
  const u = (await userRes.json()) as { id: string; username: string; global_name?: string | null };
  // Server des Nutzers (nur Name, Icon, Rechte – keine Inhalte)
  let guilds: DiscordGuildAccess[] | null = null;
  const gRes = await fetch("https://discord.com/api/v10/users/@me/guilds", { headers: { Authorization: `Bearer ${access_token}` }, signal: AbortSignal.timeout(10_000) });
  if (gRes.ok) {
    const list = (await gRes.json()) as { id: string; name: string; icon: string | null; owner: boolean; permissions: string }[];
    guilds = list.map((g) => ({ id: g.id, name: g.name, iconHash: g.icon, isOwner: g.owner, canManage: canManageGuild(g.permissions, g.owner) }));
  }
  // Das Access-Token wird nicht gespeichert – es wird nur für diese eine Abfrage benötigt.
  return { id: u.id, username: u.username, name: u.global_name ? `${u.global_name} (@${u.username})` : u.username, guilds };
}
