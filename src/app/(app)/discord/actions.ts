"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { switchBotLocale } from "@/lib/server/bot-locale";
import { enqueueDiscord } from "@/lib/server/notify";

const snowflake = z.string().trim().regex(/^\d{17,20}$/, "Ungültige Discord-ID (17–20 Ziffern)");
const optId = snowflake.optional().or(z.literal("").transform(() => undefined));
const idList = z.union([z.string(), z.array(z.string())]).optional().transform((v) => (v ? (Array.isArray(v) ? v : v.split(/[\s,]+/)) : []).map((s) => s.trim()).filter(Boolean))
  .pipe(z.array(snowflake).max(25));
const bool = z.coerce.boolean().default(false);

const CHANNEL_KEYS = ["ticketCategoryId", "ticketLogChannelId", "transcriptChannelId", "applicationChannelId", "notificationChannelId", "calendarChannelId", "announcementChannelId", "logChannelId"] as const;

export const saveDiscordSettings = secureAction(
  "bot.configure",
  z.object({
    // Server-ID, Client-ID und Bot-Token werden bei der Einrichtung gesetzt – nicht mehr über dieses Formular
    ...Object.fromEntries(CHANNEL_KEYS.map((k) => [k, optId])) as Record<(typeof CHANNEL_KEYS)[number], typeof optId>,
    supportRoleIds: idList, teamRoleIds: idList, applicationPingRoleIds: idList,
    notifyTickets: bool, notifyApplications: bool, notifyEvents: bool, notifyTasks: bool, notifyAnnouncements: bool, dmApplicants: bool,
  }),
  async (input, user) => {
    const rest = input;
    const data = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v === undefined ? null : v]));
    const before = await db.discordSettings.findUnique({ where: { id: "default" } });
    await db.discordSettings.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
    const changed = Object.keys(rest).filter((k) => JSON.stringify((before as Record<string, unknown> | null)?.[k] ?? null) !== JSON.stringify((data as Record<string, unknown>)[k] ?? null));
    await recordEvent({
      type: "discord_settings_changed", category: "bot", module: "Discord", actor: actorOf(user), source: "WEB",
      summary: t("Discord-Einstellungen geändert"),
      fields: [{ name: t("Geänderte Felder"), value: changed.join(", ").slice(0, 900) || "—" }],
      audit: { action: "update", entityType: "DiscordSettings", newValue: { changed } },
    });
    await enqueueDiscord("settings.reload", {}, `settings-reload:${Date.now()}`);
    return { ok: true, message: t("Discord-Einstellungen gespeichert.") };
  },
);

/** Sprache der Discord-Texte: unveränderte Standardtexte wechseln mit, selbst geschriebene Texte bleiben. */
export const saveBotLocale = secureAction("bot.configure", z.object({ locale: z.enum(["en", "de"]) }), async ({ locale }, user) => {
  await switchBotLocale(locale);
  await recordEvent({
    type: "bot_locale_changed", category: "bot", module: "Discord", actor: actorOf(user), source: "WEB",
    summary: t("Bot-Sprache geändert: {0}", locale === "de" ? "Deutsch" : "English"), audit: { action: "update", entityType: "DiscordSettings", newValue: { botLocale: locale } },
  });
  const key = Date.now();
  await enqueueDiscord("settings.reload", {}, `settings-reload:${key}`);
  await enqueueDiscord("modules.reload", {}, `modules-reload:${key}`);
  await enqueueDiscord("panel.refresh", {}, `panel-refresh:${key}`);
  return { ok: true, message: t("Bot-Sprache gespeichert.") };
});

export const saveTicketCategory = secureAction(
  "bot.configure",
  z.object({
    id: z.string().optional(),
    key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,32}$/, "Schlüssel: a–z, 0–9, - (2–32 Zeichen)"),
    label: z.string().trim().min(2).max(80),
    description: z.string().trim().max(100).optional(),
    emoji: z.string().trim().max(60).optional(),
    discordCategoryId: optId,
    supportRoleIds: idList,
    active: bool,
    panelText: z.string().trim().max(400).optional(),
    maxOpen: z.coerce.number().int().min(0).max(500).default(0),
    blockWhenFull: bool,
  }),
  async (input, user) => {
    const dup = await db.ticketCategory.findFirst({ where: { key: input.key, ...(input.id ? { id: { not: input.id } } : {}) } });
    if (dup) throw new ActionError(t("Schlüssel bereits vergeben."));
    const data = { key: input.key, label: input.label, description: input.description ?? null, emoji: input.emoji ?? null, discordCategoryId: input.discordCategoryId ?? null, supportRoleIds: input.supportRoleIds, active: input.active, panelText: input.panelText ?? null, maxOpen: input.maxOpen, blockWhenFull: input.blockWhenFull };
    if (input.id) await db.ticketCategory.update({ where: { id: input.id }, data });
    else {
      if ((await db.ticketCategory.count()) >= 25) throw new ActionError(t("Discord erlaubt maximal 25 Optionen im Auswahlmenü."));
      await db.ticketCategory.create({ data: { ...data, position: (await db.ticketCategory.count()) * 10 } });
    }
    await recordEvent({ type: "ticket_category_saved", category: "tickets", module: "Tickets", actor: actorOf(user), source: "WEB", report: false, summary: t("Ticketkategorie „{0}“ gespeichert", input.label), audit: { action: input.id ? "update" : "create", entityType: "TicketCategory", entityId: input.id, newValue: data } });
    await enqueueDiscord("panel.refresh", {}, `panel-refresh:${Math.floor(Date.now() / 10_000)}`);
    return { ok: true, message: t("Kategorie gespeichert – ein veröffentlichtes Panel aktualisiert der Bot automatisch.") };
  },
);

export const deleteTicketCategory = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const c = await db.ticketCategory.findUnique({ where: { id }, include: { _count: { select: { tickets: true } } } });
  if (!c) throw new ActionError(t("Kategorie nicht gefunden."));
  if (c._count.tickets) throw new ActionError(t("Kategorie hat Tickets – bitte deaktivieren statt löschen."));
  await db.ticketCategory.delete({ where: { id } });
  await recordEvent({ type: "ticket_category_deleted", category: "tickets", module: "Tickets", actor: actorOf(user), source: "WEB", report: false, summary: t("Ticketkategorie „{0}“ gelöscht", c.label), audit: { action: "delete", entityType: "TicketCategory", entityId: id } });
  return { ok: true, message: t("Kategorie gelöscht.") };
});

export const saveRoleMapping = secureAction(
  "bot.configure",
  z.object({ roleSyncEnabled: z.boolean(), mapping: z.array(z.object({ roleId: z.string(), discordRoleId: optId })).max(100) }),
  async ({ roleSyncEnabled, mapping }, user) => {
    const ids = mapping.map((m) => m.discordRoleId).filter(Boolean);
    if (new Set(ids).size !== ids.length) throw new ActionError(t("Eine Discord-Rolle kann nur einer Dashboard-Rolle zugeordnet werden."));
    await db.$transaction([
      ...mapping.map((m) => db.role.update({ where: { id: m.roleId }, data: { discordRoleId: m.discordRoleId ?? null } })),
      db.discordSettings.update({ where: { id: "default" }, data: { roleSyncEnabled } }),
    ]);
    await recordEvent({ type: "role_mapping_saved", category: "roles", module: "Discord", actor: actorOf(user), source: "WEB", summary: t("Rollen-Zuordnung gespeichert (Sync {0})", roleSyncEnabled ? "aktiv" : "inaktiv"), audit: { action: "update", entityType: "Role", newValue: { mapping, roleSyncEnabled } } });
    return { ok: true, message: t("Zuordnung gespeichert.") };
  },
);

export const triggerFullRoleSync = secureAction("bot.configure", z.object({}), async (_i, user) => {
  const s = await db.discordSettings.findUnique({ where: { id: "default" } });
  if (!s?.roleSyncEnabled) throw new ActionError(t("Rollen-Synchronisation ist deaktiviert."));
  await enqueueDiscord("role.sync_all", { requestedBy: user.displayName }, `role-sync-all:${Math.floor(Date.now() / 60_000)}`);
  await recordEvent({ type: "role_sync_requested", category: "roles", module: "Discord", actor: actorOf(user), source: "WEB", report: false, summary: t("Vollständige Rollen-Synchronisation angestoßen") });
  return { ok: true, message: t("Synchronisation an den Bot übergeben.") };
});

export const refreshGuildCache = secureAction("discord.view", z.object({}), async () => {
  await enqueueDiscord("guild.refresh", {}, `guild-refresh:${Math.floor(Date.now() / 30_000)}`);
  return { ok: true, message: t("Der Bot aktualisiert Kanäle und Rollen in wenigen Sekunden.") };
});

export const moveTicketCategory = secureAction("bot.configure", z.object({ id: z.string(), dir: z.enum(["up", "down"]) }), async ({ id, dir }) => {
  const all = await db.ticketCategory.findMany({ orderBy: { position: "asc" } });
  const i = all.findIndex((c) => c.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= all.length) return { ok: true };
  [all[i], all[j]] = [all[j], all[i]];
  await db.$transaction(all.map((c, idx) => db.ticketCategory.update({ where: { id: c.id }, data: { position: idx * 10 } })));
  await enqueueDiscord("panel.refresh", {}, `panel-refresh:${Math.floor(Date.now() / 10_000)}`);
  return { ok: true };
});
