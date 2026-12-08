"use server";

import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { encryptSecret } from "@/lib/server/crypto";
import { enqueueDiscord } from "@/lib/server/notify";

const snowflake = z.string().trim().regex(/^\d{17,20}$/, "Ungültige Discord-ID (17–20 Ziffern)");
const optId = snowflake.optional().or(z.literal("").transform(() => undefined));
const idList = z.union([z.string(), z.array(z.string())]).optional().transform((v) => (v ? (Array.isArray(v) ? v : v.split(/[\s,]+/)) : []).map((s) => s.trim()).filter(Boolean))
  .pipe(z.array(snowflake).max(25));
const bool = z.coerce.boolean().default(false);

const CHANNEL_KEYS = ["ticketCategoryId", "ticketLogChannelId", "transcriptChannelId", "applicationChannelId", "notificationChannelId", "calendarChannelId", "announcementChannelId", "logChannelId"] as const;

export const saveDiscordSettings = secureAction(
  "discord.manage",
  z.object({
    guildId: optId, clientId: optId,
    botToken: z.string().trim().max(200).optional(),
    ...Object.fromEntries(CHANNEL_KEYS.map((k) => [k, optId])) as Record<(typeof CHANNEL_KEYS)[number], typeof optId>,
    supportRoleIds: idList, teamRoleIds: idList,
    notifyTickets: bool, notifyApplications: bool, notifyEvents: bool, notifyTasks: bool, notifyAnnouncements: bool, dmApplicants: bool,
  }),
  async (input, user) => {
    if (input.botToken && !/^[\w-]{20,}\.[\w-]{4,}\.[\w-]{20,}$/.test(input.botToken)) throw new ActionError("Das sieht nicht nach einem gültigen Bot-Token aus.");
    const { botToken, ...rest } = input;
    const data = {
      ...Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v === undefined ? null : v])),
      ...(botToken ? { botTokenEnc: encryptSecret(botToken) } : {}),
    };
    const before = await db.discordSettings.findUnique({ where: { id: "default" } });
    await db.discordSettings.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
    const changed = Object.keys(rest).filter((k) => JSON.stringify((before as Record<string, unknown> | null)?.[k] ?? null) !== JSON.stringify((data as Record<string, unknown>)[k] ?? null));
    await recordEvent({
      type: "discord_settings_changed", category: "bot", module: "Discord", actor: actorOf(user), source: "WEB",
      summary: `Discord-Einstellungen geändert${botToken ? " (Bot-Token erneuert)" : ""}`,
      fields: [{ name: "Geänderte Felder", value: [...changed, ...(botToken ? ["botToken"] : [])].join(", ").slice(0, 900) || "—" }],
      // Token wird niemals protokolliert – nur, dass er geändert wurde
      audit: { action: "update", entityType: "DiscordSettings", newValue: { changed, tokenChanged: !!botToken } },
    });
    await enqueueDiscord("settings.reload", {}, `settings-reload:${Date.now()}`);
    return { ok: true, message: botToken ? "Gespeichert – der Bot verwendet den neuen Token nach einem Neustart." : "Discord-Einstellungen gespeichert." };
  },
);

export const removeBotToken = secureAction("discord.manage", z.object({}), async (_i, user) => {
  await db.discordSettings.update({ where: { id: "default" }, data: { botTokenEnc: null } });
  await recordEvent({ type: "discord_token_removed", category: "security", module: "Discord", actor: actorOf(user), source: "WEB", summary: "Gespeicherter Bot-Token entfernt", audit: { action: "delete", entityType: "DiscordSettings" } });
  return { ok: true, message: "Token entfernt – der Bot nutzt nun DISCORD_BOT_TOKEN aus der Umgebung (falls gesetzt)." };
});

export const savePanel = secureAction(
  "discord.manage",
  z.object({
    panelChannelId: optId,
    panelTitle: z.string().trim().min(3).max(100),
    panelDescription: z.string().trim().min(3).max(2000),
    panelColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    publish: z.boolean().default(false),
  }),
  async ({ publish, ...input }, user) => {
    if (publish && !input.panelChannelId) throw new ActionError("Bitte zuerst einen Kanal für das Ticketpanel festlegen.");
    await db.discordSettings.update({ where: { id: "default" }, data: { ...input, panelChannelId: input.panelChannelId ?? null } });
    if (publish) await enqueueDiscord("panel.publish", { requestedBy: user.displayName }, `panel-publish:${Math.floor(Date.now() / 10_000)}`);
    await recordEvent({ type: publish ? "panel_published" : "panel_updated", category: "bot", module: "Discord", actor: actorOf(user), source: "WEB", report: publish, summary: publish ? "Ticketpanel wird in Discord veröffentlicht" : "Ticketpanel-Texte gespeichert", audit: { action: publish ? "publish" : "update", entityType: "DiscordSettings", newValue: input } });
    return { ok: true, message: publish ? "Auftrag an den Bot übergeben – das Panel erscheint, sobald der Bot online ist." : "Panel gespeichert." };
  },
);

export const saveTicketCategory = secureAction(
  "discord.manage",
  z.object({
    id: z.string().optional(),
    key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,32}$/, "Schlüssel: a–z, 0–9, - (2–32 Zeichen)"),
    label: z.string().trim().min(2).max(80),
    description: z.string().trim().max(100).optional(),
    emoji: z.string().trim().max(8).optional(),
    discordCategoryId: optId,
    supportRoleIds: idList,
    active: bool,
  }),
  async (input, user) => {
    const dup = await db.ticketCategory.findFirst({ where: { key: input.key, ...(input.id ? { id: { not: input.id } } : {}) } });
    if (dup) throw new ActionError("Schlüssel bereits vergeben.");
    const data = { key: input.key, label: input.label, description: input.description ?? null, emoji: input.emoji ?? null, discordCategoryId: input.discordCategoryId ?? null, supportRoleIds: input.supportRoleIds, active: input.active };
    if (input.id) await db.ticketCategory.update({ where: { id: input.id }, data });
    else {
      if ((await db.ticketCategory.count()) >= 25) throw new ActionError("Discord erlaubt maximal 25 Optionen im Auswahlmenü.");
      await db.ticketCategory.create({ data: { ...data, position: (await db.ticketCategory.count()) * 10 } });
    }
    await recordEvent({ type: "ticket_category_saved", category: "tickets", module: "Tickets", actor: actorOf(user), source: "WEB", report: false, summary: `Ticketkategorie „${input.label}“ gespeichert`, audit: { action: input.id ? "update" : "create", entityType: "TicketCategory", entityId: input.id, newValue: data } });
    return { ok: true, message: "Kategorie gespeichert – Panel neu veröffentlichen, um Discord zu aktualisieren." };
  },
);

export const deleteTicketCategory = secureAction("discord.manage", z.object({ id: z.string() }), async ({ id }, user) => {
  const c = await db.ticketCategory.findUnique({ where: { id }, include: { _count: { select: { tickets: true } } } });
  if (!c) throw new ActionError("Kategorie nicht gefunden.");
  if (c._count.tickets) throw new ActionError("Kategorie hat Tickets – bitte deaktivieren statt löschen.");
  await db.ticketCategory.delete({ where: { id } });
  await recordEvent({ type: "ticket_category_deleted", category: "tickets", module: "Tickets", actor: actorOf(user), source: "WEB", report: false, summary: `Ticketkategorie „${c.label}“ gelöscht`, audit: { action: "delete", entityType: "TicketCategory", entityId: id } });
  return { ok: true, message: "Kategorie gelöscht." };
});

export const saveRoleMapping = secureAction(
  "discord.manage",
  z.object({ roleSyncEnabled: z.boolean(), mapping: z.array(z.object({ roleId: z.string(), discordRoleId: optId })).max(100) }),
  async ({ roleSyncEnabled, mapping }, user) => {
    const ids = mapping.map((m) => m.discordRoleId).filter(Boolean);
    if (new Set(ids).size !== ids.length) throw new ActionError("Eine Discord-Rolle kann nur einer Dashboard-Rolle zugeordnet werden.");
    await db.$transaction([
      ...mapping.map((m) => db.role.update({ where: { id: m.roleId }, data: { discordRoleId: m.discordRoleId ?? null } })),
      db.discordSettings.update({ where: { id: "default" }, data: { roleSyncEnabled } }),
    ]);
    await recordEvent({ type: "role_mapping_saved", category: "roles", module: "Discord", actor: actorOf(user), source: "WEB", summary: `Rollen-Zuordnung gespeichert (Sync ${roleSyncEnabled ? "aktiv" : "inaktiv"})`, audit: { action: "update", entityType: "Role", newValue: { mapping, roleSyncEnabled } } });
    return { ok: true, message: "Zuordnung gespeichert." };
  },
);

export const triggerFullRoleSync = secureAction("discord.manage", z.object({}), async (_i, user) => {
  const s = await db.discordSettings.findUnique({ where: { id: "default" } });
  if (!s?.roleSyncEnabled) throw new ActionError("Rollen-Synchronisation ist deaktiviert.");
  await enqueueDiscord("role.sync_all", { requestedBy: user.displayName }, `role-sync-all:${Math.floor(Date.now() / 60_000)}`);
  await recordEvent({ type: "role_sync_requested", category: "roles", module: "Discord", actor: actorOf(user), source: "WEB", report: false, summary: "Vollständige Rollen-Synchronisation angestoßen" });
  return { ok: true, message: "Synchronisation an den Bot übergeben." };
});

export const refreshGuildCache = secureAction("discord.view", z.object({}), async () => {
  await enqueueDiscord("guild.refresh", {}, `guild-refresh:${Math.floor(Date.now() / 30_000)}`);
  return { ok: true, message: "Der Bot aktualisiert Kanäle und Rollen in wenigen Sekunden." };
});
