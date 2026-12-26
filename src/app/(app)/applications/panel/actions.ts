"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { assertModuleUnlocked } from "@/lib/server/features";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { loadModule, reloadModules, storeModuleConfig } from "@/lib/server/bot-modules";

const snowflake = z.string().regex(/^\d{17,20}$/);
const input = z.object({
  config: z.record(z.string(), z.unknown()),
  enabled: z.boolean(),
  inboxChannelId: snowflake.nullable(),
  pingRoleIds: z.array(snowflake).max(25),
});
type Input = z.infer<typeof input>;
type User = Parameters<typeof actorOf>[0];

/** Panel-Einstellungen, Ein/Aus und den Eingangskanal fürs Team gemeinsam speichern. */
async function store({ config, enabled, inboxChannelId, pingRoleIds }: Input, user: User) {
  await storeModuleConfig("applications", config, user);
  const before = await db.botModule.findUnique({ where: { key: "applications" }, select: { enabled: true } });
  if (before?.enabled !== enabled) {
    await db.botModule.update({ where: { key: "applications" }, data: { enabled, updatedById: user.id } });
    await recordEvent({
      type: enabled ? "bot_module_enabled" : "bot_module_disabled", category: "applications", module: "Bewerbungen", actor: actorOf(user), source: "WEB",
      summary: t("Bewerbungs-Panel {0}", enabled ? "aktiviert" : "deaktiviert"), audit: { action: enabled ? "enable" : "disable", entityType: "BotModule", entityId: "applications" },
    });
  }
  const data = { applicationChannelId: inboxChannelId, applicationPingRoleIds: pingRoleIds };
  await db.discordSettings.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
}

export const saveApplicationPanel = secureAction("applications.configure", input, async (data, user) => {
  await assertModuleUnlocked(user.tenant?.guildId, "applications");
  await store(data, user);
  await reloadModules();
  return { ok: true, message: t("Gespeichert – der Bot übernimmt die Änderungen in wenigen Sekunden.") };
});

/** Speichern und das Panel sofort posten bzw. aktualisieren – wartet kurz auf die Antwort des Bots. */
export const publishApplicationPanel = secureAction("applications.configure", input, async (data, user) => {
  await assertModuleUnlocked(user.tenant?.guildId, "applications");
  if (!data.enabled) throw new ActionError(t("Bitte zuerst „Bewerbungen über Discord annehmen“ einschalten."));
  if (!data.config.channelId) throw new ActionError(t("Bitte zuerst einen Kanal für das Panel wählen."));
  await store(data, user);
  const m = await loadModule("applications");
  if (!m.config.channelId) throw new ActionError(t("Bitte zuerst einen Kanal für das Panel wählen."));
  const job = await db.discordOutbox.create({ data: { type: "module.publish", payload: { key: "applications" } } });
  await recordEvent({ type: "bot_module_published", category: "applications", module: "Bewerbungen", actor: actorOf(user), source: "WEB", summary: t("Bewerbungs-Panel veröffentlicht"), audit: { action: "publish", entityType: "BotModule", entityId: "applications" } });
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 750));
    const j = await db.discordOutbox.findUnique({ where: { id: job.id }, select: { status: true, result: true, lastError: true } });
    if (!j) break;
    if (j.status === "SENT") return { ok: true, message: typeof j.result === "string" ? j.result : t("Bewerbungs-Panel veröffentlicht.") };
    if (j.status === "FAILED" || j.status === "DEAD") {
      await db.discordOutbox.updateMany({ where: { id: job.id, status: { in: ["FAILED", "DEAD"] } }, data: { status: "DEAD" } });
      throw new ActionError(t("Veröffentlichen fehlgeschlagen: {0}", j.lastError ?? t("unbekannter Fehler")));
    }
  }
  return { ok: true, message: t("Gespeichert und an den Bot geschickt – er antwortet gerade nicht und postet das Panel, sobald er wieder erreichbar ist.") };
});
