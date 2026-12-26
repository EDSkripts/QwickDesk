"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import type { Prisma } from "@/generated/prisma/client";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";

const snowflake = z.string().regex(/^\d{17,20}$/, "Ungültige Discord-ID");
const entry = z.object({
  roleId: snowflake,
  label: z.string().trim().min(1).max(80),
  emoji: z.string().trim().max(60).default(""),
  description: z.string().trim().max(100).default(""),
});

const panelInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(60),
  channelId: snowflake.nullable(),
  mode: z.enum(["BUTTONS", "SELECT", "REACTIONS"]),
  exclusive: z.boolean(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  entries: z.array(entry).min(1, "Mindestens eine Rolle hinzufügen").max(25),
});

export const saveReactionPanel = secureAction("bot.configure", panelInput, async ({ id, ...input }, user) => {
  if (new Set(input.entries.map((e) => e.roleId)).size !== input.entries.length) throw new ActionError(t("Jede Rolle darf nur einmal vorkommen."));
  if (input.mode === "REACTIONS" && input.entries.some((e) => !e.emoji)) throw new ActionError(t("Im Reaktions-Modus braucht jede Rolle ein Emoji."));
  if (input.mode === "REACTIONS" && input.entries.length > 20) throw new ActionError(t("Discord erlaubt maximal 20 Reaktionen pro Nachricht."));
  const data = { ...input, entries: input.entries as Prisma.InputJsonValue };
  const panel = id ? await db.reactionRolePanel.update({ where: { id }, data }) : await db.reactionRolePanel.create({ data });
  await recordEvent({
    type: "reaction_panel_saved", category: "bot", module: "Reaktionsrollen", actor: actorOf(user), source: "WEB", report: false,
    summary: t("Reaktionsrollen-Panel „{0}“ gespeichert", input.name), audit: { action: id ? "update" : "create", entityType: "ReactionRolePanel", entityId: panel.id, newValue: data },
  });
  // Bereits veröffentlichte Panels automatisch aktualisieren
  if (panel.messageId) await enqueueDiscord("rr.publish", { panelId: panel.id }, `rr-publish:${panel.id}:${Math.floor(Date.now() / 5_000)}`);
  return { ok: true, message: panel.messageId ? t("Gespeichert – das Panel in Discord wird aktualisiert.") : t("Gespeichert.") };
});

export const publishReactionPanel = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const p = await db.reactionRolePanel.findUnique({ where: { id } });
  if (!p) throw new ActionError(t("Panel nicht gefunden."));
  if (!p.channelId) throw new ActionError(t("Bitte zuerst einen Kanal wählen."));
  await enqueueDiscord("rr.publish", { panelId: id }, `rr-publish:${id}:${Math.floor(Date.now() / 5_000)}`);
  await recordEvent({ type: "reaction_panel_published", category: "bot", module: "Reaktionsrollen", actor: actorOf(user), source: "WEB", summary: t("Reaktionsrollen-Panel „{0}“ wird veröffentlicht", p.name) });
  return { ok: true, message: t("Auftrag an den Bot übergeben.") };
});

export const deleteReactionPanel = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const p = await db.reactionRolePanel.findUnique({ where: { id } });
  if (!p) throw new ActionError(t("Panel nicht gefunden."));
  await db.reactionRolePanel.delete({ where: { id } });
  if (p.channelId && p.messageId) await enqueueDiscord("message.delete", { channelId: p.channelId, messageId: p.messageId }, `msg-delete:${p.messageId}`);
  await recordEvent({ type: "reaction_panel_deleted", category: "bot", module: "Reaktionsrollen", actor: actorOf(user), source: "WEB", report: false, summary: t("Reaktionsrollen-Panel „{0}“ gelöscht", p.name), audit: { action: "delete", entityType: "ReactionRolePanel", entityId: id } });
  return { ok: true, message: t("Panel gelöscht.") };
});
