import "server-only";
import { db } from "./db";
import { enqueueDiscord } from "./notify";
import { MODULE_KEYS, parseModuleConfig, type ModuleConfig, type ModuleKey } from "@/lib/bot/modules";

/** Bot über geänderte Modul-Konfiguration informieren (gebündelt: max. ein Auftrag je 5 s). */
export async function reloadModules() {
  await enqueueDiscord("modules.reload", {}, `modules-reload:${Math.floor(Date.now() / 5_000)}`);
}

export async function loadModule<K extends ModuleKey>(key: K): Promise<{ enabled: boolean; config: ModuleConfig<K>; updatedAt: Date | null }> {
  const m = await db.botModule.findUnique({ where: { key: key as string } });
  return { enabled: m?.enabled ?? false, config: parseModuleConfig(key, m?.config), updatedAt: m?.updatedAt ?? null };
}

export async function loadModuleStates() {
  const rows = await db.botModule.findMany();
  return Object.fromEntries(MODULE_KEYS.map((k) => [k, rows.find((r) => r.key === k)?.enabled ?? false])) as Record<ModuleKey, boolean>;
}
