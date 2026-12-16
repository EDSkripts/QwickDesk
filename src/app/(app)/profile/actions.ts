"use server";

import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { hashPassword, passwordPolicyError, verifyPassword } from "@/lib/server/password";
import { rateLimit } from "@/lib/server/rate-limit";
import { requestMeta, revokeAllSessions } from "@/lib/auth/session";
import { deleteStoredFile } from "@/lib/server/storage";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { themeSchema } from "@/lib/theme";

export const updateProfile = secureAction(
  null,
  z.object({ firstName: z.string().trim().max(60).optional(), lastName: z.string().trim().max(60).optional() }),
  async (input, user) => {
    await db.user.update({ where: { id: user.id }, data: { firstName: input.firstName ?? null, lastName: input.lastName ?? null } });
    await recordEvent({ type: "profile_updated", category: "team", module: "Profil", actor: actorOf(user), source: "WEB", report: false, summary: "Profil aktualisiert", audit: { action: "update", entityType: "User", entityId: user.id, targetUserId: user.id, newValue: input } });
    return { ok: true, message: "Profil gespeichert." };
  },
);

export const changePassword = secureAction(
  null,
  z.object({ current: z.string().min(1, "Aktuelles Passwort fehlt").max(200), next: z.string().max(200), confirm: z.string().max(200), logoutOthers: z.boolean().default(true) }),
  async (input, user) => {
    const rl = await rateLimit(`pwchange:${user.id}`, 5, 900);
    if (!rl.ok) throw new ActionError("Zu viele Versuche – bitte später erneut.");
    if (input.next !== input.confirm) throw new ActionError("Die neuen Passwörter stimmen nicht überein.");
    const policy = passwordPolicyError(input.next);
    if (policy) throw new ActionError(policy);
    const u = await db.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
    if (u?.passwordHash && !(await verifyPassword(u.passwordHash, input.current))) {
      await recordEvent({ type: "password_change_failed", category: "security", module: "Sicherheit", actor: actorOf(user), source: "WEB", severity: "WARNING", report: false, summary: "Passwortänderung: falsches aktuelles Passwort", audit: { action: "password_failed", entityType: "User", entityId: user.id, ip: (await requestMeta()).ip } });
      throw new ActionError("Das aktuelle Passwort ist falsch.");
    }
    if (u?.passwordHash && (await verifyPassword(u.passwordHash, input.next))) throw new ActionError("Das neue Passwort muss sich vom alten unterscheiden.");
    await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.next) } });
    if (input.logoutOthers) await revokeAllSessions(user.id, true);
    await recordEvent({ type: "password_changed", category: "security", module: "Sicherheit", actor: actorOf(user), source: "WEB", summary: `${user.displayName} hat das Passwort geändert`, audit: { action: "password_change", entityType: "User", entityId: user.id, targetUserId: user.id, ip: (await requestMeta()).ip } });
    return { ok: true, message: input.logoutOthers ? "Passwort geändert – andere Sitzungen wurden abgemeldet." : "Passwort geändert." };
  },
);

export const revokeSession = secureAction(null, z.object({ id: z.string() }), async ({ id }, user) => {
  if (id === user.sessionId) throw new ActionError("Die aktuelle Sitzung bitte über „Abmelden“ beenden.");
  const r = await db.session.updateMany({ where: { id, userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!r.count) throw new ActionError("Sitzung nicht gefunden.");
  await recordEvent({ type: "session_revoked", category: "security", module: "Sicherheit", actor: actorOf(user), source: "WEB", report: false, summary: "Eine Sitzung wurde abgemeldet", audit: { action: "revoke_session", entityType: "Session", targetUserId: user.id } });
  return { ok: true, message: "Sitzung beendet." };
});

export const revokeOtherSessions = secureAction(null, z.object({}), async (_i, user) => {
  await revokeAllSessions(user.id, true);
  await recordEvent({ type: "sessions_revoked", category: "security", module: "Sicherheit", actor: actorOf(user), source: "WEB", report: false, summary: "Alle anderen Sitzungen abgemeldet", audit: { action: "revoke_sessions", entityType: "Session", targetUserId: user.id } });
  return { ok: true, message: "Alle anderen Sitzungen wurden beendet." };
});

export const removeAvatar = secureAction(null, z.object({}), async (_i, user) => {
  const u = await db.user.findUnique({ where: { id: user.id }, select: { avatarPath: true } });
  await db.user.update({ where: { id: user.id }, data: { avatarPath: null } });
  await deleteStoredFile(u?.avatarPath).catch(() => undefined);
  return { ok: true, message: "Profilbild entfernt." };
});

export const unlinkDiscord = secureAction(null, z.object({}), async (_i, user) => {
  const u = await db.user.findUnique({ where: { id: user.id }, select: { discordId: true, passwordHash: true } });
  if (!u?.discordId) throw new ActionError("Kein Discord-Konto verknüpft.");
  if (!u.passwordHash) throw new ActionError("Lege zuerst ein Passwort fest – sonst könntest du dich nicht mehr anmelden.");
  await db.user.update({ where: { id: user.id }, data: { discordId: null, discordName: null } });
  await recordEvent({ type: "discord_unlinked", category: "security", module: "Sicherheit", actor: actorOf(user), source: "WEB", summary: `${user.displayName} hat die Discord-Verknüpfung entfernt`, audit: { action: "discord_unlink", entityType: "User", entityId: user.id, targetUserId: user.id } });
  return { ok: true, message: "Discord-Verknüpfung entfernt." };
});

/** Persönlicher Farbverlauf; null = Standard (Weiß) */
export const saveTheme = secureAction(null, z.object({ theme: themeSchema.nullable() }), async ({ theme }, user) => {
  await db.user.update({ where: { id: user.id }, data: { theme: theme ?? Prisma.DbNull } });
  revalidatePath("/", "layout");
  return { ok: true, message: theme ? "Farbverlauf gespeichert." : "Standardfarben wiederhergestellt." };
});
