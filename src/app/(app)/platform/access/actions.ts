"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { loadAccess, saveAccess } from "@/lib/server/access-control";
import { mainDb } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { isPlatformAdmin } from "@/lib/server/features";

/** Registrierung sperren, Wartungsmodus und Hinweistext – nur QwickDesk-Team. */
export const updateAccess = secureAction(
  null,
  z.object({ signupLocked: z.boolean().optional(), maintenance: z.boolean().optional(), message: z.string().trim().max(500, "Höchstens 500 Zeichen").optional() }),
  async (input, user) => {
    if (!(await isPlatformAdmin(user.id))) throw new ActionError(t("Nur das QwickDesk-Team kann den Zugang ändern."));
    const before = await loadAccess();
    const next = { ...before, ...input };
    await saveAccess(next, user.id);
    const summary =
      input.maintenance !== undefined ? (next.maintenance ? t("Wartungsmodus eingeschaltet") : t("Wartungsmodus ausgeschaltet"))
      : input.signupLocked !== undefined ? (next.signupLocked ? t("Registrierung gesperrt") : t("Registrierung geöffnet"))
      : t("Text des Wartungs-Banners gespeichert");
    await recordEvent({
      type: "platform_access_changed", category: "settings", module: "Team-Verwaltung", actor: actorOf(user), source: "WEB", summary,
      audit: { action: "update", entityType: "Setting", entityId: "platform:access", oldValue: before, newValue: next },
    }, mainDb);
    return { ok: true, message: `${summary}.` };
  },
);
