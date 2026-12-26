import "server-only";
import { t, tr } from "@/lib/i18n";
import { markBotLocale } from "@/lib/i18n/register";
import { db } from "./db";
import { enqueueDiscord } from "./notify";
import type { Prisma } from "@/generated/prisma/client";
import { ActionError } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { recordEvent } from "./events";
import { MODULES, MODULE_KEYS, parseModuleConfig, type ModuleConfig, type ModuleKey } from "@/lib/bot/modules";

/** Bot über geänderte Modul-Konfiguration informieren (gebündelt: max. ein Auftrag je 5 s). */
export async function reloadModules() {
  await enqueueDiscord("modules.reload", {}, `modules-reload:${Math.floor(Date.now() / 5_000)}`);
}

/** Bot-Sprache des Servers für diese Anfrage merken – Vorgabetexte der Module richten sich danach. */
export async function applyBotLocale() {
  const s = await db.discordSettings.findUnique({ where: { id: "default" }, select: { botLocale: true } });
  markBotLocale(s?.botLocale);
}

export async function loadModule<K extends ModuleKey>(key: K): Promise<{ enabled: boolean; config: ModuleConfig<K>; updatedAt: Date | null }> {
  const [m] = await Promise.all([db.botModule.findUnique({ where: { key: key as string } }), applyBotLocale()]);
  return { enabled: m?.enabled ?? false, config: parseModuleConfig(key, m?.config), updatedAt: m?.updatedAt ?? null };
}

export async function loadModuleStates() {
  const rows = await db.botModule.findMany();
  return Object.fromEntries(MODULE_KEYS.map((k) => [k, rows.find((r) => r.key === k)?.enabled ?? false])) as Record<ModuleKey, boolean>;
}

/** Modul-Konfiguration prüfen, speichern und protokollieren. Die Rechteprüfung macht die aufrufende Server-Action. */
export async function storeModuleConfig(key: ModuleKey, config: Record<string, unknown>, user: Parameters<typeof actorOf>[0]) {
  await applyBotLocale();
  const r = MODULES[key].schema.safeParse(config);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new ActionError(t("Ungültige Eingabe{0}: {1}", issue?.path.length ? t(" bei „{0}“", issue.path.join(".")) : "", tr(issue?.message) ?? t("unbekannt")));
  }
  const data = r.data as Prisma.InputJsonValue;
  const before = await db.botModule.findUnique({ where: { key } });
  await db.botModule.upsert({ where: { key }, create: { key, enabled: false, config: data, updatedById: user.id }, update: { config: data, updatedById: user.id } });
  await recordEvent({
    type: "bot_module_configured", category: "bot", module: "Bot-Einstellungen", actor: actorOf(user), source: "WEB",
    summary: t("Modul „{0}“ konfiguriert", MODULES[key].label),
    audit: { action: "update", entityType: "BotModule", entityId: key, oldValue: (before?.config ?? null) as Prisma.InputJsonValue, newValue: data },
  });
}
