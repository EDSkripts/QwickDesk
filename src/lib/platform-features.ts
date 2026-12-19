/**
 * Bereiche, die das QwickDesk-Team pro Server freischalten kann.
 * Neue Bereiche hier eintragen – die Team-Seite „Alle Server“ zeigt sie automatisch an.
 */
export const GUILD_FEATURES = {
  customBot: { label: "Eigener Bot", description: "Eigener Bot mit eigenem Namen und Logo statt des QwickDesk-Bots." },
} as const;

export type GuildFeatureKey = keyof typeof GUILD_FEATURES;
export const GUILD_FEATURE_KEYS = Object.keys(GUILD_FEATURES) as GuildFeatureKey[];
export type GuildFeatures = Partial<Record<GuildFeatureKey, boolean>>;

export function isGuildFeatureKey(v: string): v is GuildFeatureKey {
  return Object.hasOwn(GUILD_FEATURES, v);
}

/** Gespeichertes JSON robust einlesen – unbekannte Schlüssel und Nicht-Booleans fallen weg. */
export function parseGuildFeatures(raw: unknown): GuildFeatures {
  const out: GuildFeatures = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) if (isGuildFeatureKey(k) && v === true) out[k] = true;
  return out;
}
