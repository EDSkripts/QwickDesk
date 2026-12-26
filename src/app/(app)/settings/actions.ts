"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { invalidateReportCache, recordEvent } from "@/lib/server/events";
import { REPORT_CATEGORIES, getSetting, setSetting, type ReportCategory } from "@/lib/server/settings";
import { processWebhookQueue } from "@/lib/server/reporting";

const general = z.object({
  appName: z.string().trim().min(2).max(40),
  organization: z.string().trim().min(1).max(80),
  timezone: z.string().trim().refine((tz) => { try { new Intl.DateTimeFormat("de-DE", { timeZone: tz }); return true; } catch { return false; } }, "Unbekannte Zeitzone"),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Farbe im Format #RRGGBB"),
});
const security = z.object({
  sessionHours: z.coerce.number().int().min(1).max(72),
  rememberDays: z.coerce.number().int().min(1).max(90),
  maxFailedLogins: z.coerce.number().int().min(3).max(20),
  lockMinutes: z.coerce.number().int().min(1).max(1440),
});
const privacy = z.object({
  applicationRetentionDays: z.coerce.number().int().min(7).max(3650),
  ticketRetentionDays: z.coerce.number().int().min(0).max(3650),
  auditRetentionDays: z.coerce.number().int().min(30).max(3650),
  webhookRetentionDays: z.coerce.number().int().min(1).max(365),
});

const LABEL = { get general() { return t("Allgemein"); }, get security() { return t("Sicherheit"); }, get privacy() { return t("Datenschutz"); } } as const;

function saver<K extends "general" | "security" | "privacy">(key: K, schema: z.ZodType) {
  return secureAction("settings.manage", schema, async (input, user) => {
    const old = await getSetting(key);
    await setSetting(key, input as never, user.id);
    await recordEvent({
      type: "settings_changed", category: key === "security" ? "security" : "settings", module: "Einstellungen", actor: actorOf(user), source: "WEB",
      summary: t("Einstellungen „{0}“ geändert", LABEL[key]), fields: [{ name: t("Bereich"), value: LABEL[key] }],
      audit: { action: "update", entityType: "Setting", entityId: key, oldValue: old, newValue: input },
    });
    return { ok: true, message: t("Einstellungen gespeichert.") };
  });
}

export const saveGeneral = saver("general", general);
export const saveSecurity = saver("security", security);
export const savePrivacy = saver("privacy", privacy);

export const saveReportCategories = secureAction(
  "settings.manage",
  z.object({ enabled: z.array(z.string()).max(30) }),
  async ({ enabled }, user) => {
    const value = Object.fromEntries(Object.keys(REPORT_CATEGORIES).map((k) => [k, enabled.includes(k)])) as Record<ReportCategory, boolean>;
    const old = await getSetting("reports");
    await setSetting("reports", value, user.id);
    invalidateReportCache();
    // Bewusst immer reporten (Kategorie "settings" könnte gerade deaktiviert worden sein → dann nur protokolliert)
    await recordEvent({ type: "report_categories_changed", category: "settings", module: "Einstellungen", actor: actorOf(user), source: "WEB", summary: t("Report-Kategorien geändert"), audit: { action: "update", entityType: "Setting", entityId: "reports", oldValue: old, newValue: value } });
    return { ok: true, message: t("Report-Kategorien gespeichert.") };
  },
);

export const sendTestReport = secureAction("settings.manage", z.object({}), async (_i, user) => {
  if (!process.env.DISCORD_WEBHOOK_URL) return { ok: false, error: t("DISCORD_WEBHOOK_URL ist nicht gesetzt – bitte in der .env eintragen und neu starten.") };
  await recordEvent({ type: "test_report", category: "system", module: "System", actor: actorOf(user), source: "WEB", summary: t("Testbericht aus den Einstellungen"), fields: [{ name: t("Zweck"), value: t("Verbindungstest des Reporting-Systems") }] });
  const r = await processWebhookQueue(5);
  return r.sent > 0 ? { ok: true, message: t("Testbericht wurde an Discord gesendet.") } : { ok: false, error: t("Senden fehlgeschlagen – Details siehe Report-Warteschlange.") };
});

export const retryReports = secureAction("settings.manage", z.object({}), async (_i, user) => {
  const r = await db.webhookQueue.updateMany({ where: { status: { in: ["FAILED", "DEAD", "SKIPPED"] } }, data: { status: "PENDING", attempts: 0, nextAttemptAt: new Date(), lockedUntil: null } });
  await recordEvent({ type: "reports_retried", category: "system", module: "System", actor: actorOf(user), source: "WEB", report: false, summary: t("{0} fehlgeschlagene Reports erneut eingereiht", r.count), audit: { action: "retry", entityType: "WebhookQueue" } });
  return { ok: true, message: t("{0} Reports erneut eingereiht.", r.count) };
});

export const retryOutbox = secureAction(["settings.manage", "discord.manage", "bot.configure"], z.object({}), async (_i, user) => {
  const r = await db.discordOutbox.updateMany({ where: { status: { in: ["FAILED", "DEAD"] } }, data: { status: "PENDING", attempts: 0, nextAttemptAt: new Date(), lockedUntil: null } });
  await recordEvent({ type: "outbox_retried", category: "bot", module: "Discord", actor: actorOf(user), source: "WEB", report: false, summary: t("{0} Discord-Aufträge erneut eingereiht", r.count), audit: { action: "retry", entityType: "DiscordOutbox" } });
  return { ok: true, message: t("{0} Aufträge erneut eingereiht.", r.count) };
});
