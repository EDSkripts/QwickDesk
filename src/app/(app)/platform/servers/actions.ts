"use server";

import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { mainDb } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { isPlatformAdmin, setGuildFeature } from "@/lib/server/features";
import { GUILD_FEATURES, GUILD_FEATURE_KEYS } from "@/lib/platform-features";

/** Bereich für einen Server freischalten oder sperren – nur QwickDesk-Team. */
export const setServerFeature = secureAction(
  null,
  z.object({
    guildId: z.string().regex(/^\d{17,20}$/, "Ungültige Server-ID"),
    feature: z.enum(GUILD_FEATURE_KEYS as [string, ...string[]]),
    enabled: z.boolean(),
  }),
  async ({ guildId, feature, enabled }, user) => {
    if (!(await isPlatformAdmin(user.id))) throw new ActionError("Nur das QwickDesk-Team kann Bereiche freischalten.");
    const key = feature as keyof typeof GUILD_FEATURES;
    const next = await setGuildFeature(guildId, key, enabled);
    if (!next) throw new ActionError("Server nicht gefunden.");
    const label = GUILD_FEATURES[key].label;
    await recordEvent({
      type: "guild_feature_changed", category: "settings", module: "Team-Verwaltung", actor: actorOf(user), source: "WEB",
      summary: `„${label}“ für Server ${guildId} ${enabled ? "freigeschaltet" : "gesperrt"}`,
      audit: { action: "update", entityType: "Guild", entityId: guildId, newValue: { [key]: enabled } },
    }, mainDb);
    return { ok: true, message: `„${label}“ ${enabled ? "freigeschaltet" : "gesperrt"}.` };
  },
);
