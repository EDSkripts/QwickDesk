import type { ModuleKey } from "@/lib/bot/modules";
import { t } from "@/lib/i18n";

/**
 * Module, die auf jedem Server zuerst gesperrt sind („In Arbeit“).
 * Das QwickDesk-Team schaltet sie unter „Serverübersicht“ pro Server frei.
 */
export const LOCKED_MODULES = ["ai", "honeypot", "polls", "reviews", "applications", "suggestions", "customCommands"] as const satisfies readonly ModuleKey[];
export type LockedModuleKey = (typeof LOCKED_MODULES)[number];

const MODULE_LABELS: Record<LockedModuleKey, string> = {
  ai: "KI-Assistent",
  get honeypot() { return t("Honeypot-Moderator"); },
  get polls() { return t("Umfragen"); },
  get reviews() { return t("Bewertungen"); },
  get applications() { return t("Bewerbungen"); },
  get suggestions() { return t("Vorschläge"); },
  get customCommands() { return t("Benutzerdefinierte Befehle"); },
};

/** Schlüssel einer Modul-Freischaltung im gespeicherten JSON, z. B. „module:ai“. */
export const moduleFeatureKey = <K extends LockedModuleKey>(k: K) => `module:${k}` as const;

/**
 * Bereiche, die das QwickDesk-Team pro Server freischalten kann.
 * Neue Bereiche hier eintragen – die Team-Seite „Serverübersicht“ zeigt sie automatisch an.
 */
export const GUILD_FEATURES = {
  customBot: { get label() { return t("Eigener Bot"); }, get description() { return t("Eigener Bot mit eigenem Namen und Logo statt des QwickDesk-Bots."); }, group: "feature" },
  ...(Object.fromEntries(
    LOCKED_MODULES.map((k) => [moduleFeatureKey(k), { label: MODULE_LABELS[k], description: t("Modul „{0}“ – ohne Freischaltung steht dort „In Arbeit“.", MODULE_LABELS[k]), group: "module" }]),
  ) as Record<`module:${LockedModuleKey}`, { label: string; description: string; group: "module" }>),
} as const;

export type GuildFeatureKey = keyof typeof GUILD_FEATURES;
export const GUILD_FEATURE_KEYS = Object.keys(GUILD_FEATURES) as GuildFeatureKey[];
export type GuildFeatures = Partial<Record<GuildFeatureKey, boolean>>;

export function isGuildFeatureKey(v: string): v is GuildFeatureKey {
  return Object.hasOwn(GUILD_FEATURES, v);
}

export function isLockedModuleKey(v: string): v is LockedModuleKey {
  return (LOCKED_MODULES as readonly string[]).includes(v);
}

/** Gespeichertes JSON robust einlesen – unbekannte Schlüssel und Nicht-Booleans fallen weg. */
export function parseGuildFeatures(raw: unknown): GuildFeatures {
  const out: GuildFeatures = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) if (isGuildFeatureKey(k) && v === true) out[k] = true;
  return out;
}

/** Ist ein Modul auf einem Server nutzbar? Nicht sperrbare Module sind immer frei. */
export function isModuleUnlocked(features: GuildFeatures, key: string): boolean {
  return !isLockedModuleKey(key) || features[moduleFeatureKey(key)] === true;
}

/** Alle Module, die mit diesen Freischaltungen noch gesperrt sind. */
export function lockedModulesFor(features: GuildFeatures): LockedModuleKey[] {
  return LOCKED_MODULES.filter((k) => !isModuleUnlocked(features, k));
}
