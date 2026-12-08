import "server-only";

export const OAUTH_STATE_COOKIE = "nexora_oauth_state";

export function oauthConfig() {
  const enabled = process.env.DISCORD_OAUTH_ENABLED === "true";
  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  if (!enabled || !clientId || !clientSecret) return null;
  return { clientId, clientSecret, redirectUri: `${appUrl}/api/auth/discord/callback`, appUrl };
}

/** Code gegen Token tauschen und den Discord-Benutzer laden (nur Scope „identify“). */
export async function fetchDiscordUser(code: string) {
  const cfg = oauthConfig();
  if (!cfg) throw new Error("OAuth nicht konfiguriert");
  const tokenRes = await fetch("https://discord.com/api/v10/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: "authorization_code", code, redirect_uri: cfg.redirectUri }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!tokenRes.ok) throw new Error(`Token-Austausch fehlgeschlagen (${tokenRes.status})`);
  const { access_token } = (await tokenRes.json()) as { access_token: string };
  const userRes = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${access_token}` }, signal: AbortSignal.timeout(10_000) });
  if (!userRes.ok) throw new Error(`Discord-Benutzer konnte nicht geladen werden (${userRes.status})`);
  const u = (await userRes.json()) as { id: string; username: string; global_name?: string | null };
  // Das Access-Token wird nicht gespeichert – es wird nur für diese eine Abfrage benötigt.
  return { id: u.id, name: u.global_name ? `${u.global_name} (@${u.username})` : u.username };
}
