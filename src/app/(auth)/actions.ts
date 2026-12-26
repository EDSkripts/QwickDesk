"use server";

import { cookies } from "next/headers";
import { t } from "@/lib/i18n";
import { redirect } from "next/navigation";
import { z } from "zod";
import { mainDb as db, markRequestTenant, TENANT_COOKIE } from "@/lib/server/db";
import { randomToken, sha256 } from "@/lib/server/crypto";
import { burnPasswordCheck, hashPassword, passwordPolicyError, verifyPassword } from "@/lib/server/password";
import { rateLimit } from "@/lib/server/rate-limit";
import { recordEvent } from "@/lib/server/events";
import { getSetting } from "@/lib/server/settings";
import { sendMail } from "@/lib/server/mail";
import { createSession, destroyCurrentSession, requestMeta, revokeAllSessions } from "@/lib/auth/session";
import { getCurrentUser } from "@/lib/auth/dal";

export type FormState = { error?: string; success?: string } | undefined;

const GENERIC_LOGIN_ERROR = "E-Mail/Benutzername oder Passwort ist falsch.";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Bitte E-Mail oder Benutzernamen eingeben.").max(200),
  password: z.string().min(1, "Bitte Passwort eingeben.").max(200),
  remember: z.boolean(),
});

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  // Anmeldung läuft immer auf der Hauptdatenbank; die Server-Auswahl wird zurückgesetzt
  markRequestTenant(null);
  (await cookies()).delete(TENANT_COOKIE);
  const parsed = loginSchema.safeParse({
    identifier: formData.get("identifier"),
    password: formData.get("password"),
    remember: formData.get("remember") === "on",
  });
  if (!parsed.success) return { error: t(parsed.error.issues[0].message) };
  const { identifier, password, remember } = parsed.data;
  const { ip } = await requestMeta();
  const ident = identifier.toLowerCase();

  // Brute-Force-Schutz: pro IP und pro Konto-Kennung
  const [ipLimit, idLimit] = await Promise.all([
    rateLimit(`login:ip:${ip}`, 30, 15 * 60),
    rateLimit(`login:id:${ident}`, 10, 15 * 60),
  ]);
  if (!ipLimit.ok || !idLimit.ok) {
    await db.loginAttempt.create({ data: { identifier: ident, ip, success: false } });
    return { error: t("Zu viele Anmeldeversuche. Bitte in {0} Minuten erneut versuchen.", Math.ceil(Math.max(ipLimit.retryAfter, idLimit.retryAfter) / 60)) };
  }

  const sec = await getSetting("security");
  const user = await db.user.findFirst({
    where: { OR: [{ email: ident }, { username: { equals: identifier } }] },
  });

  if (!user || !user.passwordHash || !user.loginEnabled) {
    await burnPasswordCheck(password);
    await db.loginAttempt.create({ data: { identifier: ident, ip, success: false } });
    return { error: t(GENERIC_LOGIN_ERROR) };
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await burnPasswordCheck(password);
    return { error: t("Dieses Konto ist wegen zu vieler Fehlversuche vorübergehend gesperrt.") };
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    const failed = user.failedLogins + 1;
    const lock = failed >= sec.maxFailedLogins;
    await db.user.update({
      where: { id: user.id },
      data: { failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + sec.lockMinutes * 60_000) : null },
    });
    await db.loginAttempt.create({ data: { identifier: ident, ip, success: false } });
    if (lock) {
      await recordEvent({
        type: "account_locked",
        category: "security",
        module: "Authentifizierung",
        actor: { id: null, label: "System" },
        source: "WEB",
        severity: "SECURITY",
        summary: t("Konto {0} nach {1} Fehlversuchen für {2} Minuten gesperrt", user.username, sec.maxFailedLogins, sec.lockMinutes),
        fields: [{ name: t("Konto"), value: user.username }],
        result: t("Gesperrt"),
        audit: { action: "lock", entityType: "User", entityId: user.id, targetUserId: user.id, ip },
      });
    }
    return { error: t(GENERIC_LOGIN_ERROR) };
  }

  if (user.status !== "ACTIVE") return { error: t("Dieses Konto ist deaktiviert. Wende dich an die Teamleitung.") };

  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date(), lastActiveAt: new Date() } });
  await db.loginAttempt.create({ data: { identifier: ident, ip, success: true } });
  await createSession(user.id, remember);
  await recordEvent({
    type: "login",
    category: "security",
    module: "Authentifizierung",
    actor: { id: user.id, label: user.username },
    source: "WEB",
    summary: t("{0} hat sich angemeldet{1}", user.username, remember ? t(" (angemeldet bleiben)") : ""),
    report: false,
    audit: { action: "login", entityType: "User", entityId: user.id, ip },
  });
  redirect("/dashboard");
}

export async function logoutAction() {
  // Anmeldung läuft immer auf der Hauptdatenbank; die Server-Auswahl wird zurückgesetzt
  markRequestTenant(null);
  (await cookies()).delete(TENANT_COOKIE);
  const user = await getCurrentUser();
  await destroyCurrentSession();
  if (user) {
    await recordEvent({
      type: "logout",
      category: "security",
      module: "Authentifizierung",
      actor: { id: user.id, label: user.displayName },
      source: "WEB",
      summary: t("{0} hat sich abgemeldet", user.displayName),
      report: false,
      audit: { action: "logout", entityType: "User", entityId: user.id },
    });
  }
  redirect("/login");
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  // Anmeldung läuft immer auf der Hauptdatenbank; die Server-Auswahl wird zurückgesetzt
  markRequestTenant(null);
  (await cookies()).delete(TENANT_COOKIE);
  const email = z.string().trim().toLowerCase().email().safeParse(formData.get("email"));
  const neutral = { success: t("Falls ein Konto mit dieser E-Mail existiert, wurde ein Link zum Zurücksetzen versendet.") };
  if (!email.success) return { error: t("Bitte eine gültige E-Mail-Adresse eingeben.") };
  const { ip } = await requestMeta();
  const rl = await rateLimit(`forgot:${ip}`, 5, 15 * 60);
  if (!rl.ok) return neutral;

  const user = await db.user.findUnique({ where: { email: email.data } });
  if (!user || user.status !== "ACTIVE" || !user.loginEnabled) return neutral;

  const token = randomToken(32);
  await db.passwordResetToken.create({ data: { id: sha256(token), userId: user.id, expiresAt: new Date(Date.now() + 60 * 60_000) } });
  const link = `${process.env.APP_URL ?? "http://localhost:3000"}/reset-password?token=${token}`;
  const mail = await sendMail(
    user.email,
    t("QwickDesk – Passwort zurücksetzen"),
    t("Hallo {0},\n\nüber folgenden Link kannst du innerhalb von 60 Minuten ein neues Passwort festlegen:\n{1}\n\nFalls du das nicht angefordert hast, ignoriere diese E-Mail.", user.username, link),
  ).catch((e) => {
    console.error("[mail] Versand fehlgeschlagen", e);
    return { sent: false as const };
  });
  if (!mail.sent) {
    // Ohne SMTP: Link nur ins Server-Log (Zugriff ausschließlich für Server-Administratoren)
    console.warn(`[auth] SMTP nicht konfiguriert – Reset-Link für ${user.username}: ${link}`);
  }
  await recordEvent({
    type: "password_reset_requested",
    category: "security",
    module: "Authentifizierung",
    actor: { id: user.id, label: user.username },
    source: "WEB",
    severity: "SECURITY",
    summary: t("Passwort-Zurücksetzung für {0} angefordert", user.username),
    report: false,
    audit: { action: "password_reset_request", entityType: "User", entityId: user.id, ip },
  });
  return neutral;
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  // Anmeldung läuft immer auf der Hauptdatenbank; die Server-Auswahl wird zurückgesetzt
  markRequestTenant(null);
  (await cookies()).delete(TENANT_COOKIE);
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password !== confirm) return { error: t("Die Passwörter stimmen nicht überein.") };
  const policy = passwordPolicyError(password);
  if (policy) return { error: policy };

  const { ip } = await requestMeta();
  const rl = await rateLimit(`reset:${ip}`, 10, 15 * 60);
  if (!rl.ok) return { error: t("Zu viele Versuche. Bitte später erneut versuchen.") };

  const row = await db.passwordResetToken.findUnique({ where: { id: sha256(token) }, include: { user: true } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return { error: t("Dieser Link ist ungültig oder abgelaufen.") };

  await db.$transaction([
    db.user.update({ where: { id: row.userId }, data: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null } }),
    db.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
  ]);
  await revokeAllSessions(row.userId);
  await recordEvent({
    type: "password_reset",
    category: "security",
    module: "Authentifizierung",
    actor: { id: row.userId, label: row.user.username },
    source: "WEB",
    severity: "SECURITY",
    summary: t("Passwort von {0} wurde zurückgesetzt, alle Sessions widerrufen", row.user.username),
    fields: [{ name: t("Konto"), value: row.user.username }],
    audit: { action: "password_reset", entityType: "User", entityId: row.userId, targetUserId: row.userId, ip },
  });
  return { success: t("Passwort aktualisiert. Du kannst dich jetzt anmelden.") };
}
