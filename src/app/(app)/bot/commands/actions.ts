"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { RESERVED_COMMANDS } from "@/lib/bot/reserved-commands";

const syncCommands = () => enqueueDiscord("commands.sync", {}, `commands-sync:${Math.floor(Date.now() / 5_000)}`);

export const saveCustomCommand = secureAction(
  "bot.configure",
  z.object({
    id: z.string().optional(),
    name: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{1,32}$/, "Nur Kleinbuchstaben, Ziffern, - und _ (max. 32)"),
    description: z.string().trim().min(1).max(100),
    response: z.string().trim().min(1).max(4000),
    embed: z.boolean(),
    embedTitle: z.string().trim().max(256).nullable(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    ephemeral: z.boolean(),
    allowedRoleIds: z.array(z.string().regex(/^\d{17,20}$/)).max(25),
    enabled: z.boolean(),
  }),
  async ({ id, ...data }, user) => {
    if ((RESERVED_COMMANDS as readonly string[]).includes(data.name)) throw new ActionError(t("/{0} ist ein eingebauter Befehl.", data.name));
    if (!data.embed && data.response.length > 2000) throw new ActionError(t("Ohne Embed sind maximal 2000 Zeichen möglich."));
    const dup = await db.customCommand.findUnique({ where: { name: data.name } });
    if (dup && dup.id !== id) throw new ActionError(`/${data.name} existiert bereits.`);
    if (!id && (await db.customCommand.count()) >= 50) throw new ActionError(t("Maximal 50 eigene Befehle."));
    const c = id ? await db.customCommand.update({ where: { id }, data }) : await db.customCommand.create({ data });
    await syncCommands();
    await recordEvent({
      type: "custom_command_saved", category: "bot", module: "Benutzerdefinierte Befehle", actor: actorOf(user), source: "WEB", report: false,
      summary: t("Befehl /{0} gespeichert", c.name), audit: { action: id ? "update" : "create", entityType: "CustomCommand", entityId: c.id, newValue: data },
    });
    return { ok: true, message: t("Gespeichert – der Bot registriert den Befehl in wenigen Sekunden.") };
  },
);

export const deleteCustomCommand = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const c = await db.customCommand.findUnique({ where: { id } });
  if (!c) throw new ActionError(t("Nicht gefunden."));
  await db.customCommand.delete({ where: { id } });
  await syncCommands();
  await recordEvent({ type: "custom_command_deleted", category: "bot", module: "Benutzerdefinierte Befehle", actor: actorOf(user), source: "WEB", report: false, summary: t("Befehl /{0} gelöscht", c.name), audit: { action: "delete", entityType: "CustomCommand", entityId: id } });
  return { ok: true, message: t("Gelöscht.") };
});
