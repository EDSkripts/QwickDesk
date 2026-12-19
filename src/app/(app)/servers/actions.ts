"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { mainDb as db, TENANT_COOKIE } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { decryptSecret, encryptSecret } from "@/lib/server/crypto";
import { managedGuild } from "@/lib/server/guilds";
import { getFeatures, isPlatformAdmin, setFeature } from "@/lib/server/features";

const API = "https://discord.com/api/v10";
const TOKEN_RE = /^[\w-]{20,}\.[\w-]{4,}\.[\w-]{20,}$/;
const guildIdSchema = z.string().regex(/^\d{15,25}$/, "Ungültige Server-ID");

async function discordBot<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ActionError("Discord ist gerade nicht erreichbar. Bitte in einer Minute erneut versuchen.");
  }
  if (res.status === 401) throw new ActionError("Discord lehnt den Token ab – bitte im Developer Portal einen neuen Token erzeugen.");
  if (res.status === 429) throw new ActionError("Discord bremst gerade (zu viele Änderungen). Bitte später erneut versuchen.");
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string; errors?: unknown } | null;
    throw new ActionError(`Discord meldet einen Fehler (${res.status})${body?.message ? `: ${body.message}` : ""}.`);
  }
  return (await res.json()) as T;
}

/** „Eigener Bot“ ist noch in Arbeit: nur nutzbar, wenn freigeschaltet – oder für den Plattform-Admin (zum Testen). */
async function requireCustomBotAccess(userId: string) {
  if ((await getFeatures()).customBot || (await isPlatformAdmin(userId))) return;
  throw new ActionError("„Eigener Bot“ ist noch in Arbeit und noch nicht freigeschaltet.");
}

/** Funktion „Eigener Bot“ für alle freischalten oder sperren – nur Plattform-Admin. */
export const setCustomBotFeature = secureAction(null, z.object({ enabled: z.boolean() }), async ({ enabled }, user) => {
  if (!(await isPlatformAdmin(user.id))) throw new ActionError("Nur der Plattform-Admin kann diese Funktion freischalten.");
  await setFeature("customBot", enabled, user.id);
  await recordEvent({
    type: "feature_changed", category: "settings", module: "Eigener Bot", actor: actorOf(user), source: "WEB",
    summary: `Funktion „Eigener Bot“ ${enabled ? "freigeschaltet" : "gesperrt (In Arbeit)"}`,
    audit: { action: "update", entityType: "Setting", entityId: "features", newValue: { customBot: enabled } },
  }, db);
  return { ok: true, message: enabled ? "„Eigener Bot“ ist für alle freigeschaltet." : "„Eigener Bot“ ist wieder gesperrt." };
});

async function requireManaged(userId: string, guildId: string) {
  const g = await managedGuild(userId, guildId);
  if (!g) throw new ActionError("Du darfst diesen Server nicht verwalten (laut deiner letzten Discord-Anmeldung).");
  return g;
}

/** Eigenen Bot für einen Server hinterlegen: Token prüfen, Name/Logo übernehmen, verschlüsselt speichern. */
export const saveCustomBot = secureAction(null, z.object({ guildId: guildIdSchema, token: z.string().trim().min(1).max(200) }), async ({ guildId, token }, user) => {
  await requireCustomBotAccess(user.id);
  await requireManaged(user.id, guildId);
  if (!TOKEN_RE.test(token)) throw new ActionError("Das sieht nicht nach einem gültigen Bot-Token aus.");

  const me = await discordBot<{ id: string; username: string; avatar: string | null; bot?: boolean }>(token, "/users/@me");
  if (!me.bot) throw new ActionError("Das ist kein Bot-Konto.");
  const app = await discordBot<{ id: string }>(token, "/oauth2/applications/@me");

  // Nicht den Haupt-Bot oder einen Bot eines anderen Servers verwenden
  const main = await db.discordSettings.findUnique({ where: { id: "default" }, select: { botTokenEnc: true, musicBotTokenEnc: true } });
  for (const enc of [main?.botTokenEnc, main?.musicBotTokenEnc]) {
    if (enc) {
      try { if (decryptSecret(enc).split(".")[0] === token.split(".")[0]) throw new ActionError("Dieser Bot wird bereits vom System selbst verwendet."); }
      catch (e) { if (e instanceof ActionError) throw e; }
    }
  }
  const other = await db.customBot.findFirst({ where: { botUserId: me.id, guildId: { not: guildId } }, select: { guildId: true } });
  if (other) throw new ActionError("Dieser Bot ist bereits für einen anderen Server hinterlegt.");

  const data = { applicationId: app.id, botUserId: me.id, name: me.username, avatarHash: me.avatar, tokenEnc: encryptSecret(token), enabled: true, status: "PENDING", lastError: null };
  await db.customBot.upsert({ where: { guildId }, create: { guildId, createdById: user.id, ...data }, update: data });
  await recordEvent({
    type: "custom_bot_saved", category: "bot", module: "Eigener Bot", actor: actorOf(user), source: "WEB",
    summary: `Eigener Bot „${me.username}“ für Server ${guildId} hinterlegt`, audit: { action: "update", entityType: "CustomBot", entityId: guildId, newValue: { name: me.username, botUserId: me.id } },
  });
  return { ok: true, message: `Bot „${me.username}“ gespeichert.` };
});

const AVATAR_RE = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;

/** Name und/oder Logo des eigenen Bots direkt bei Discord ändern. */
export const updateCustomBotProfile = secureAction(
  null,
  z.object({
    guildId: guildIdSchema,
    username: z.string().trim().min(2, "Name: mindestens 2 Zeichen").max(32, "Name: höchstens 32 Zeichen").optional(),
    avatar: z.string().max(1_950_000, "Bild zu groß (max. 1,4 MB)").regex(AVATAR_RE, "Bitte ein Bild (PNG, JPG, GIF, WebP) wählen").optional(),
  }),
  async ({ guildId, username, avatar }, user) => {
    await requireCustomBotAccess(user.id);
    await requireManaged(user.id, guildId);
    const bot = await db.customBot.findUnique({ where: { guildId } });
    if (!bot) throw new ActionError("Für diesen Server ist kein eigener Bot hinterlegt.");
    if (!username && !avatar) throw new ActionError("Nichts zu ändern.");
    const body: Record<string, string> = {};
    if (username && username !== bot.name) body.username = username;
    if (avatar) body.avatar = avatar;
    if (!Object.keys(body).length) return { ok: true, message: "Keine Änderung." };
    const me = await discordBot<{ username: string; avatar: string | null }>(decryptSecret(bot.tokenEnc), "/users/@me", { method: "PATCH", body: JSON.stringify(body) });
    await db.customBot.update({ where: { guildId }, data: { name: me.username, avatarHash: me.avatar } });
    await recordEvent({
      type: "custom_bot_profile", category: "bot", module: "Eigener Bot", actor: actorOf(user), source: "WEB",
      summary: `Eigener Bot für Server ${guildId}: ${[body.username && "Name", body.avatar && "Logo"].filter(Boolean).join(" und ")} geändert`,
      audit: { action: "update", entityType: "CustomBot", entityId: guildId, newValue: { name: me.username, avatarChanged: !!body.avatar } },
    });
    return { ok: true, message: "Bei Discord aktualisiert." };
  },
);

/** Eigenen Bot entfernen – der Server nutzt danach wieder den QwickDesk-Bot. */
export const removeCustomBot = secureAction(null, z.object({ guildId: guildIdSchema }), async ({ guildId }, user) => {
  await requireManaged(user.id, guildId);
  await db.customBot.deleteMany({ where: { guildId } });
  await recordEvent({
    type: "custom_bot_removed", category: "bot", module: "Eigener Bot", actor: actorOf(user), source: "WEB",
    summary: `Eigener Bot für Server ${guildId} entfernt`, audit: { action: "delete", entityType: "CustomBot", entityId: guildId },
  });
  return { ok: true, message: "Eigener Bot entfernt – der Server nutzt wieder den QwickDesk-Bot." };
});

/**
 * Server verwalten: eigene Datenbank anfordern (richtet der Server-Dienst ein) und den Server im Dashboard wählen.
 * Gibt zurück, ob die Datenbank schon bereit ist – sonst zeigt die Seite „wird eingerichtet“.
 */
export const enterServer = secureAction(null, z.object({ guildId: guildIdSchema }), async ({ guildId }, user) => {
  const g = await requireManaged(user.id, guildId);
  const [guild, own] = await Promise.all([
    db.guild.findUnique({ where: { id: guildId } }),
    db.customBot.findUnique({ where: { guildId }, select: { guildId: true } }),
  ]);
  const botPresent = !!guild && !guild.leftAt;
  if (!botPresent && !own) throw new ActionError("Lade zuerst den QwickDesk-Bot ein oder hinterlege einen eigenen Bot.");
  // Server-Eintrag sicherstellen (bei eigenem Bot ist der QwickDesk-Bot evtl. nicht auf dem Server)
  const row = guild ?? (await db.guild.create({ data: { id: guildId, name: g.name, iconHash: g.iconHash, leftAt: new Date() } }));
  if (!row.tenantReadyAt && !row.tenantRequestedAt) {
    await db.guild.update({ where: { id: guildId }, data: { tenantRequestedAt: new Date(), tenantError: null } });
    await recordEvent({
      type: "tenant_requested", category: "bot", module: "Server", actor: actorOf(user), source: "WEB",
      summary: `Eigene Datenbank für „${g.name}“ angefordert`, audit: { action: "create", entityType: "Guild", entityId: guildId },
    });
  }
  if (!row.tenantReadyAt) return { ok: true, data: { ready: false } };
  (await cookies()).set(TENANT_COOKIE, guildId, { httpOnly: true, sameSite: "lax", secure: (process.env.APP_URL ?? "").startsWith("https://"), path: "/" });
  return { ok: true, data: { ready: true } };
});

/** Zurück zum Hauptserver (eigene Server-Auswahl aufheben). */
export const leaveServer = secureAction(null, z.object({}), async () => {
  (await cookies()).delete(TENANT_COOKIE);
  return { ok: true };
});

/** Fehlgeschlagene Einrichtung erneut anfordern. */
export const retryServerSetup = secureAction(null, z.object({ guildId: guildIdSchema }), async ({ guildId }, user) => {
  await requireManaged(user.id, guildId);
  await db.guild.updateMany({ where: { id: guildId, tenantReadyAt: null }, data: { tenantRequestedAt: new Date(), tenantError: null } });
  return { ok: true, message: "Einrichtung wird erneut versucht." };
});
