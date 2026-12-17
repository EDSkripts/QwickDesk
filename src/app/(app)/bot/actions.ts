"use server";

import { z } from "zod";
import { escalationSchema } from "@/lib/ticket-escalation";
import type { Prisma } from "@/generated/prisma/client";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";
import { deleteStoredFile } from "@/lib/server/storage";
import { reloadModules } from "@/lib/server/bot-modules";
import { MODULES, MODULE_KEYS, parseModuleConfig, type ModuleKey } from "@/lib/bot/modules";
import { supportHoursSchema } from "@/lib/support-hours";

const moduleKey = z.enum(MODULE_KEYS as [ModuleKey, ...ModuleKey[]]);

export const toggleModule = secureAction("bot.configure", z.object({ key: moduleKey, enabled: z.boolean() }), async ({ key, enabled }, user) => {
  const existing = await db.botModule.findUnique({ where: { key } });
  const config = parseModuleConfig(key, existing?.config) as Prisma.InputJsonValue;
  await db.botModule.upsert({ where: { key }, create: { key, enabled, config, updatedById: user.id }, update: { enabled, updatedById: user.id } });
  await recordEvent({
    type: enabled ? "bot_module_enabled" : "bot_module_disabled", category: "bot", module: "Bot-Einstellungen", actor: actorOf(user), source: "WEB",
    summary: `Modul „${MODULES[key].label}“ ${enabled ? "aktiviert" : "deaktiviert"}`, audit: { action: enabled ? "enable" : "disable", entityType: "BotModule", entityId: key },
  });
  await reloadModules();
  return { ok: true, message: `${MODULES[key].label} ${enabled ? "aktiviert" : "deaktiviert"}.` };
});

async function storeModuleConfig(key: ModuleKey, config: Record<string, unknown>, user: Parameters<typeof actorOf>[0]) {
    const r = MODULES[key].schema.safeParse(config);
    if (!r.success) {
      const issue = r.error.issues[0];
      throw new ActionError(`Ungültige Eingabe${issue?.path.length ? ` bei „${issue.path.join(".")}“` : ""}: ${issue?.message ?? "unbekannt"}`);
    }
    const data = r.data as Prisma.InputJsonValue;
    const before = await db.botModule.findUnique({ where: { key } });
    await db.botModule.upsert({ where: { key }, create: { key, enabled: false, config: data, updatedById: user.id }, update: { config: data, updatedById: user.id } });
    await recordEvent({
      type: "bot_module_configured", category: "bot", module: "Bot-Einstellungen", actor: actorOf(user), source: "WEB",
      summary: `Modul „${MODULES[key].label}“ konfiguriert`,
      audit: { action: "update", entityType: "BotModule", entityId: key, oldValue: (before?.config ?? null) as Prisma.InputJsonValue, newValue: data },
    });
}

export const saveModuleConfig = secureAction(
  "bot.configure",
  z.object({ key: moduleKey, config: z.record(z.string(), z.unknown()) }),
  async ({ key, config }, user) => {
    await storeModuleConfig(key, config, user);
    await reloadModules();
    return { ok: true, message: "Gespeichert – der Bot übernimmt die Änderungen in wenigen Sekunden." };
  },
);

/**
 * „Veröffentlichen“: speichert (falls übergeben), schickt das Modul sofort an den Bot und wartet kurz auf seine Antwort,
 * damit im Dashboard steht, was in Discord passiert ist.
 */
export const publishModule = secureAction(
  "bot.configure",
  z.object({ key: moduleKey, config: z.record(z.string(), z.unknown()).optional() }),
  async ({ key, config }, user) => {
    if (config) await storeModuleConfig(key, config, user);
    const job = await db.discordOutbox.create({ data: { type: "module.publish", payload: { key } } });
    await recordEvent({
      type: "bot_module_published", category: "bot", module: "Bot-Einstellungen", actor: actorOf(user), source: "WEB",
      summary: `Modul „${MODULES[key].label}“ veröffentlicht`, audit: { action: "publish", entityType: "BotModule", entityId: key },
    });
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 750));
      const j = await db.discordOutbox.findUnique({ where: { id: job.id }, select: { status: true, result: true, lastError: true } });
      if (!j) break;
      if (j.status === "SENT") return { ok: true, message: `${MODULES[key].label}: ${typeof j.result === "string" ? j.result : "veröffentlicht"}.` };
      if (j.status === "FAILED" || j.status === "DEAD") {
        // nicht still im Hintergrund wiederholen – der Fehler wird hier gemeldet
        await db.discordOutbox.updateMany({ where: { id: job.id, status: { in: ["FAILED", "DEAD"] } }, data: { status: "DEAD" } });
        throw new ActionError(`Veröffentlichen fehlgeschlagen: ${j.lastError ?? "unbekannter Fehler"}`);
      }
    }
    return { ok: true, message: "Gespeichert und an den Bot geschickt – er antwortet gerade nicht und übernimmt es, sobald er wieder erreichbar ist." };
  },
);

export const deleteAsset = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const asset = await db.botAsset.findUnique({ where: { id } });
  if (!asset) throw new ActionError("Datei nicht gefunden.");
  // Verwendungen entfernen (Panel-Banner, Begrüßungsbild, Warteraum-Playlist)
  await db.discordSettings.updateMany({ where: { panelBannerAssetId: id }, data: { panelBannerAssetId: null } });
  await db.discordSettings.updateMany({ where: { panelLogoAssetId: id }, data: { panelLogoAssetId: null } });
  for (const key of ["welcome", "waitingRoom"] as const) {
    const m = await db.botModule.findUnique({ where: { key } });
    if (!m) continue;
    const cfg = parseModuleConfig(key, m.config) as Record<string, unknown>;
    if (key === "welcome") {
      const w = cfg.welcome as { imageAssetId: string | null };
      if (w.imageAssetId === id) w.imageAssetId = null;
      const card = cfg.card as { backgroundAssetId: string | null };
      if (card.backgroundAssetId === id) card.backgroundAssetId = null;
    } else {
      cfg.playlist = (cfg.playlist as string[]).filter((x) => x !== id);
    }
    await db.botModule.update({ where: { key }, data: { config: cfg as Prisma.InputJsonValue } });
  }
  await db.botAsset.delete({ where: { id } });
  await deleteStoredFile(asset.storagePath);
  await recordEvent({ type: "bot_asset_deleted", category: "bot", module: "Bot-Einstellungen", actor: actorOf(user), source: "WEB", report: false, summary: `Bot-Datei „${asset.name}“ gelöscht`, audit: { action: "delete", entityType: "BotAsset", entityId: id } });
  await reloadModules();
  return { ok: true, message: "Datei gelöscht." };
});

// ───────────── Ticket-Panel ─────────────

const snowflake = z.string().trim().regex(/^\d{17,20}$/, "Ungültige Discord-ID");
const optId = snowflake.optional().or(z.literal("").transform(() => undefined));

export const savePanelDesign = secureAction(
  "bot.configure",
  z.object({
    panelChannelId: optId,
    panelTitle: z.string().trim().min(3).max(100),
    panelDescription: z.string().trim().min(3).max(600),
    panelColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    panelRules: z.string().max(1200),
    panelSignature: z.string().max(200),
    panelShowLoad: z.boolean(),
    panelLoadText: z.string().max(400),
    panelShowLogo: z.boolean(),
    panelBannerAssetId: z.string().nullable(),
    panelLogoAssetId: z.string().nullable(),
    supportHoursEnabled: z.boolean(),
    supportHours: supportHoursSchema,
    supportOutsideMode: z.enum(["info", "block"]),
    supportOutsideText: z.string().trim().max(400),
    ticketCreatorCanClose: z.boolean(),
    ticketAutoArchiveMinutes: z.coerce.number().int().min(0).max(1440),
    ticketEscalation: escalationSchema.default([]),
    publish: z.boolean().default(false),
  }),
  async ({ publish, ...input }, user) => {
    if (publish && !input.panelChannelId) throw new ActionError("Bitte zuerst einen Kanal für das Ticket-Panel wählen.");
    if (input.panelBannerAssetId && !(await db.botAsset.findFirst({ where: { id: input.panelBannerAssetId, kind: "image" } }))) throw new ActionError("Banner-Bild nicht gefunden.");
    if (input.panelLogoAssetId && !(await db.botAsset.findFirst({ where: { id: input.panelLogoAssetId, kind: "image" } }))) throw new ActionError("Logo nicht gefunden.");
    if (input.supportHoursEnabled && !input.supportHours.some((d) => d.open)) throw new ActionError("Bitte mindestens einen Tag mit Supportzeit eintragen – oder die Supportzeiten ausschalten.");
    await db.discordSettings.upsert({
      where: { id: "default" },
      create: { id: "default", ...input, panelChannelId: input.panelChannelId ?? null },
      update: { ...input, panelChannelId: input.panelChannelId ?? null },
    });
    if (publish) await enqueueDiscord("panel.publish", { requestedBy: user.displayName }, `panel-publish:${Math.floor(Date.now() / 10_000)}`);
    else await enqueueDiscord("settings.reload", {}, `settings-reload:${Math.floor(Date.now() / 5_000)}`);
    await recordEvent({
      type: publish ? "panel_published" : "panel_updated", category: "bot", module: "Ticket-Panel", actor: actorOf(user), source: "WEB", report: publish,
      summary: publish ? "Ticket-Panel wird in Discord veröffentlicht/aktualisiert" : "Ticket-Panel-Design gespeichert",
      audit: { action: publish ? "publish" : "update", entityType: "DiscordSettings", newValue: input },
    });
    return { ok: true, message: publish ? "Auftrag an den Bot übergeben – das Panel erscheint bzw. aktualisiert sich, sobald der Bot online ist." : "Panel gespeichert." };
  },
);

export const publishCaptchaPanel = secureAction("bot.configure", z.object({}), async (_i, user) => {
  await enqueueDiscord("captcha.publish", {}, `captcha-publish:${Math.floor(Date.now() / 5_000)}`);
  await recordEvent({ type: "captcha_published", category: "bot", module: "Captcha", actor: actorOf(user), source: "WEB", report: false, summary: "Captcha-Nachricht wird veröffentlicht" });
  return { ok: true, message: "Auftrag an den Bot übergeben." };
});

export const liftLockdown = secureAction("bot.configure", z.object({}), async (_i, user) => {
  await enqueueDiscord("antiraid.unlock", {}, `antiraid-unlock:${Math.floor(Date.now() / 5_000)}`);
  await recordEvent({ type: "lockdown_lifted", category: "security", module: "Anti-Raid", actor: actorOf(user), source: "WEB", summary: "Lockdown manuell aufgehoben" });
  return { ok: true, message: "Der Bot gibt die Kanäle wieder frei." };
});

/**
 * Kanäle und Rollen sofort neu vom Discord-Server laden (z. B. nach dem Anlegen eines Kanals).
 * Wartet kurz, bis der Bot geantwortet hat, damit die Auswahllisten direkt aktuell sind.
 */
export const syncGuildNow = secureAction(["bot.configure", "discord.view"], z.object({}), async () => {
  const s = await db.discordSettings.findUnique({ where: { id: "default" }, select: { guildId: true } });
  if (!s?.guildId) throw new ActionError("Es ist noch kein Discord-Server eingetragen.");
  const before = (await db.discordGuild.findUnique({ where: { id: s.guildId }, select: { updatedAt: true } }))?.updatedAt.getTime() ?? 0;
  await enqueueDiscord("guild.refresh", {}, `guild-refresh:${Date.now()}`);
  for (let i = 0; i < 24; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const g = await db.discordGuild.findUnique({ where: { id: s.guildId }, select: { updatedAt: true, channels: true, roles: true } });
    if (g && g.updatedAt.getTime() > before) {
      return { ok: true, message: `Aktualisiert: ${(g.channels as unknown[]).length} Kanäle und ${(g.roles as unknown[]).length} Rollen.` };
    }
  }
  return { ok: true, message: "Der Bot lädt die Kanäle – bitte die Seite in ein paar Sekunden neu laden. (Läuft der Bot?)" };
});
