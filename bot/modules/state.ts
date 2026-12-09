import { db } from "@/lib/server/db";
import { MODULE_KEYS, parseModuleConfig, type ModuleConfig, type ModuleKey } from "@/lib/bot/modules";

/** Laufzeit-Cache der Modul-Konfiguration (aus BotModule). Neu geladen per Outbox „modules.reload“ und minütlich. */
const state = new Map<ModuleKey, { enabled: boolean; config: unknown }>();
const listeners: (() => void | Promise<void>)[] = [];

export async function reloadModuleState() {
  const rows = await db.botModule.findMany();
  for (const k of MODULE_KEYS) {
    const r = rows.find((x) => x.key === k);
    state.set(k, { enabled: r?.enabled ?? false, config: parseModuleConfig(k, r?.config) });
  }
  for (const l of listeners) await Promise.resolve(l()).catch((e) => console.error("[bot] Modul-Listener:", e));
}

/** Wird nach jedem Neuladen aufgerufen (z. B. um Befehle neu zu registrieren). */
export function onModulesReloaded(fn: () => void | Promise<void>) {
  listeners.push(fn);
}

export function enabled(key: ModuleKey) {
  return state.get(key)?.enabled ?? false;
}

export function cfg<K extends ModuleKey>(key: K): ModuleConfig<K> {
  return (state.get(key)?.config ?? parseModuleConfig(key, {})) as ModuleConfig<K>;
}

/** Zustand, den der Bot selbst pflegt (z. B. Nachrichten-IDs), getrennt von der Konfiguration aus dem Dashboard. */
export async function getBotState<T>(name: string, fallback: T): Promise<T> {
  const row = await db.setting.findUnique({ where: { key: `botstate:${name}` } });
  return (row?.value as T | undefined) ?? fallback;
}

export async function setBotState(name: string, value: unknown) {
  await db.setting.upsert({ where: { key: `botstate:${name}` }, create: { key: `botstate:${name}`, value: value as object }, update: { value: value as object } });
}
