"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { mainDb } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { isPlatformAdmin, setGuildFeature, setGuildFeatures } from "@/lib/server/features";
import { GUILD_FEATURES, GUILD_FEATURE_KEYS, LOCKED_MODULES, moduleFeatureKey } from "@/lib/platform-features";

/** Bereich für einen Server freischalten oder sperren – nur QwickDesk-Team. */
export const setServerFeature = secureAction(
  null,
  z.object({
    guildId: z.string().regex(/^\d{17,20}$/, "Ungültige Server-ID"),
    feature: z.enum(GUILD_FEATURE_KEYS as [string, ...string[]]),
    enabled: z.boolean(),
  }),
  async ({ guildId, feature, enabled }, user) => {
    if (!(await isPlatformAdmin(user.id))) throw new ActionError(t("Nur das QwickDesk-Team kann Bereiche freischalten."));
    const key = feature as keyof typeof GUILD_FEATURES;
    const next = await setGuildFeature(guildId, key, enabled);
    if (!next) throw new ActionError(t("Server nicht gefunden."));
    const label = GUILD_FEATURES[key].label;
    await recordEvent({
      type: "guild_feature_changed", category: "settings", module: "Team-Verwaltung", actor: actorOf(user), source: "WEB",
      summary: t("„{0}“ für Server {1} {2}", label, guildId, enabled ? t("freigeschaltet") : t("gesperrt")),
      audit: { action: "update", entityType: "Guild", entityId: guildId, newValue: { [key]: enabled } },
    }, mainDb);
    return { ok: true, message: t("„{0}“ {1}.", label, enabled ? t("freigeschaltet") : t("gesperrt")) };
  },
);

/** Alle sperrbaren Module eines Servers auf einmal freischalten oder sperren – nur QwickDesk-Team. */
export const setAllServerModules = secureAction(
  null,
  z.object({ guildId: z.string().regex(/^\d{17,20}$/, "Ungültige Server-ID"), enabled: z.boolean() }),
  async ({ guildId, enabled }, user) => {
    if (!(await isPlatformAdmin(user.id))) throw new ActionError(t("Nur das QwickDesk-Team kann Module freischalten."));
    const keys = LOCKED_MODULES.map(moduleFeatureKey);
    const next = await setGuildFeatures(guildId, keys, enabled);
    if (!next) throw new ActionError(t("Server nicht gefunden."));
    await recordEvent({
      type: "guild_feature_changed", category: "settings", module: "Team-Verwaltung", actor: actorOf(user), source: "WEB",
      summary: t("Alle Module für Server {0} {1}", guildId, enabled ? t("freigeschaltet") : t("gesperrt")),
      audit: { action: "update", entityType: "Guild", entityId: guildId, newValue: Object.fromEntries(keys.map((k) => [k, enabled])) },
    }, mainDb);
    return { ok: true, message: enabled ? t("Alle Module freigeschaltet.") : t("Alle Module gesperrt – dort steht jetzt „In Arbeit“.") };
  },
);
