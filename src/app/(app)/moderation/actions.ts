"use server";

import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { CASE_TYPES } from "@/lib/bot/mod-types";

const snowflake = z.string().trim().regex(/^\d{17,20}$/, "Ungültige Discord-Nutzer-ID");

export const createModAction = secureAction(
  "bot.moderate",
  z.object({
    targetId: snowflake,
    type: z.enum(["WARN", "TIMEOUT", "KICK", "BAN", "UNBAN", "UNTIMEOUT", "NOTE"]),
    reason: z.string().trim().min(2, "Bitte einen Grund angeben").max(500),
    durationMin: z.number().int().min(1).max(40320).default(60),
  }),
  async ({ targetId, type, reason, durationMin }, user) => {
    if (type === "NOTE") {
      const known = await db.modCase.findFirst({ where: { targetId }, orderBy: { createdAt: "desc" } });
      await db.modCase.create({ data: { type, targetId, targetTag: known?.targetTag ?? targetId, moderatorId: user.discordId, moderatorTag: user.displayName, reason, source: "WEB" } });
      return { ok: true, message: "Notiz gespeichert." };
    }
    await enqueueDiscord("mod.action", { targetId, type, reason, durationMin, moderatorId: user.discordId, moderatorTag: user.displayName }, `mod:${type}:${targetId}:${Math.floor(Date.now() / 5_000)}`);
    await recordEvent({ type: "mod_action_requested", category: "security", module: "Moderation", actor: actorOf(user), source: "WEB", summary: `${CASE_TYPES[type].label} für ${targetId} angefordert` });
    return { ok: true, message: "Auftrag an den Bot übergeben – der Fall erscheint, sobald er ausgeführt wurde." };
  },
);

export const revokeCase = secureAction("bot.moderate", z.object({ id: z.string() }), async ({ id }, user) => {
  const c = await db.modCase.findUnique({ where: { id } });
  if (!c || !c.active) throw new ActionError("Fall nicht gefunden oder bereits aufgehoben.");
  await db.modCase.update({ where: { id }, data: { active: false } });
  const undo = c.type === "BAN" ? "UNBAN" : c.type === "TIMEOUT" && c.expiresAt && c.expiresAt > new Date() ? "UNTIMEOUT" : null;
  if (undo) await enqueueDiscord("mod.action", { targetId: c.targetId, type: undo, reason: `Fall #${c.number} aufgehoben`, moderatorId: user.discordId, moderatorTag: user.displayName }, `mod:${undo}:${c.targetId}:${id}`);
  await recordEvent({ type: "mod_case_revoked", category: "security", module: "Moderation", actor: actorOf(user), source: "WEB", summary: `Fall #${c.number} (${CASE_TYPES[c.type as keyof typeof CASE_TYPES]?.label ?? c.type}) aufgehoben`, audit: { action: "update", entityType: "ModCase", entityId: id } });
  return { ok: true, message: undo ? "Aufgehoben – der Bot hebt die Strafe in Discord auf." : "Aufgehoben (zählt nicht mehr für die Eskalation)." };
});
