/**
 * Bot-Module: Katalog + Konfigurationsschemas.
 * Gemeinsam genutzt von Web (Validierung beim Speichern) und Bot (Laufzeit-Konfiguration).
 * Kein "server-only" – wird auch vom Bot-Prozess importiert.
 */
import { z } from "zod";

const id = z.string().regex(/^\d{17,20}$/);
const optId = z.string().regex(/^\d{17,20}$/).nullable().default(null);
const ids = z.array(id).max(50).default([]);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#3b82f6");
const text = (max: number, def = "") => z.string().max(max).default(def);
const uid = z.string().min(1).max(40);

// ───────────── Schemas ─────────────

export const welcomeSchema = z.object({
  welcome: z.object({
    enabled: z.boolean().default(true),
    channelId: optId,
    message: text(1800, "Willkommen {user} auf **{server}**! Du bist unser {memberCount}. Mitglied. 🎉"),
    embed: z.boolean().default(true),
    title: text(200, "Willkommen!"),
    color: color,
    imageAssetId: z.string().nullable().default(null),
    showAvatar: z.boolean().default(true),
  }).prefault({}),
  dm: z.object({
    enabled: z.boolean().default(false),
    message: text(1800, "Hey {username}, schön dass du da bist! Lies dir bitte die Regeln durch."),
  }).prefault({}),
  goodbye: z.object({
    enabled: z.boolean().default(false),
    channelId: optId,
    message: text(1800, "**{username}** hat den Server verlassen. Wir sind jetzt {memberCount} Mitglieder."),
    embed: z.boolean().default(true),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#64748b"),
  }).prefault({}),
  autoRoleIds: ids,
  botRoleIds: ids,
});

export const moderationSchema = z.object({
  logChannelId: optId,
  modRoleIds: ids,
  dmOnAction: z.boolean().default(true),
  escalation: z.array(z.object({
    warns: z.number().int().min(1).max(50),
    action: z.enum(["TIMEOUT", "KICK", "BAN"]),
    durationMin: z.number().int().min(1).max(40320).default(60),
  })).max(10).default([{ warns: 3, action: "TIMEOUT", durationMin: 60 }, { warns: 5, action: "KICK", durationMin: 60 }]),
  filters: z.object({
    invites: z.boolean().default(false),
    links: z.boolean().default(false),
    allowedDomains: z.array(z.string().max(100)).max(100).default(["maavim-modding.com", "youtube.com", "youtu.be"]),
    badWords: z.array(z.string().max(60)).max(500).default([]),
    action: z.enum(["DELETE", "DELETE_WARN", "DELETE_TIMEOUT"]).default("DELETE_WARN"),
    timeoutMin: z.number().int().min(1).max(40320).default(10),
    exemptRoleIds: ids,
    exemptChannelIds: ids,
  }).prefault({}),
});

const schedule = z.object({
  type: z.enum(["daily", "weekly", "interval"]).default("daily"),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("12:00"),
  weekday: z.number().int().min(0).max(6).default(1),
  everyHours: z.number().int().min(1).max(168).default(24),
});

export const automationsSchema = z.object({
  autoResponders: z.array(z.object({
    id: uid,
    trigger: z.string().min(1).max(100),
    match: z.enum(["contains", "exact", "startsWith"]).default("contains"),
    response: z.string().min(1).max(1800),
    reply: z.boolean().default(true),
    channelIds: ids,
    enabled: z.boolean().default(true),
  })).max(50).default([]),
  scheduled: z.array(z.object({
    id: uid,
    channelId: id,
    message: z.string().min(1).max(1800),
    embed: z.boolean().default(false),
    color: color,
    schedule: schedule.prefault({}),
    enabled: z.boolean().default(true),
  })).max(30).default([]),
  timezone: z.string().max(60).default("Europe/Berlin"),
});

export const customCommandsSchema = z.object({});

export const invitesSchema = z.object({
  logChannelId: optId,
  fakeAccountDays: z.number().int().min(0).max(365).default(7),
  message: text(500, "{user} ist beigetreten – eingeladen von **{inviter}** ({invites} Einladungen)."),
});

export const pollsSchema = z.object({
  defaultChannelId: optId,
  managerRoleIds: ids,
});

export const embedsSchema = z.object({});

export const statsChannelsSchema = z.object({
  intervalMin: z.number().int().min(10).max(1440).default(10),
  channels: z.array(z.object({
    id: uid,
    channelId: id,
    template: z.string().min(1).max(90),
  })).max(10).default([]),
});

export const tempChannelsSchema = z.object({
  hubs: z.array(z.object({
    id: uid,
    hubChannelId: id,
    categoryId: optId,
    nameTemplate: z.string().min(1).max(90).default("🔊 {user}"),
    userLimit: z.number().int().min(0).max(99).default(0),
    ownerCanManage: z.boolean().default(true),
  })).max(10).default([]),
});

export const socialSchema = z.object({
  intervalMin: z.number().int().min(2).max(120).default(5),
});

export const antiRaidSchema = z.object({
  alertChannelId: optId,
  alertRoleId: optId,
  exemptRoleIds: ids,
  raid: z.object({
    enabled: z.boolean().default(true),
    joins: z.number().int().min(3).max(100).default(8),
    windowSec: z.number().int().min(5).max(300).default(15),
    action: z.enum(["ALERT", "KICK", "LOCKDOWN"]).default("LOCKDOWN"),
    lockdownMinutes: z.number().int().min(1).max(1440).default(15),
    lockdownChannelIds: ids,
  }).prefault({}),
  accountAge: z.object({
    enabled: z.boolean().default(false),
    minDays: z.number().int().min(1).max(365).default(3),
    action: z.enum(["ALERT", "KICK"]).default("KICK"),
  }).prefault({}),
  spam: z.object({
    enabled: z.boolean().default(true),
    messages: z.number().int().min(3).max(30).default(6),
    windowSec: z.number().int().min(2).max(60).default(5),
    timeoutMin: z.number().int().min(1).max(40320).default(10),
  }).prefault({}),
  mentions: z.object({
    enabled: z.boolean().default(true),
    max: z.number().int().min(2).max(50).default(6),
    timeoutMin: z.number().int().min(1).max(40320).default(30),
  }).prefault({}),
});

export const waitingRoomSchema = z.object({
  voiceChannelId: optId,
  notifyChannelId: optId,
  notifyRoleId: optId,
  supportRoomIds: ids,
  playlist: z.array(z.string()).max(50).default([]),
  volume: z.number().int().min(1).max(100).default(35),
  shuffle: z.boolean().default(false),
  message: text(500, "🎧 **{user}** wartet im Support-Warteraum."),
  dmUser: z.boolean().default(true),
  dmMessage: text(500, "Danke für deine Geduld! Ein Teammitglied ist gleich für dich da. 🎶"),
});

export const captchaSchema = z.object({
  verifyChannelId: optId,
  verifiedRoleId: optId,
  unverifiedRoleId: optId,
  length: z.number().int().min(4).max(8).default(6),
  attempts: z.number().int().min(1).max(10).default(3),
  kickAfterMinutes: z.number().int().min(0).max(10080).default(0),
  title: text(200, "🔐 Verifizierung"),
  message: text(1500, "Willkommen auf **{server}**! Klicke auf **Verifizieren** und gib den Code aus dem Bild ein, um Zugriff auf den Server zu erhalten."),
  color: color,
});

// ───────────── Katalog ─────────────

export const MODULES = {
  welcome: { label: "Begrüßung & Abschied", icon: "HandHeart", description: "Willkommens- und Abschiedsnachrichten, DM an neue Mitglieder, Rollen beim Beitritt.", schema: welcomeSchema },
  reactionRoles: { label: "Reaktionsrollen", icon: "MousePointerClick", description: "Rollen per Button, Auswahlmenü oder Reaktion selbst vergeben.", schema: z.object({}) },
  moderation: { label: "Moderation", icon: "Gavel", description: "Verwarnungen, Timeouts, Kicks, Bans mit Fallakte, Eskalation und Wortfilter.", schema: moderationSchema },
  automations: { label: "Automatisierungen", icon: "Workflow", description: "Auto-Antworten auf Schlüsselwörter und geplante Nachrichten.", schema: automationsSchema },
  customCommands: { label: "Benutzerdefinierte Befehle", icon: "SquareTerminal", description: "Eigene Slash-Befehle mit Text- oder Embed-Antwort.", schema: customCommandsSchema },
  invites: { label: "Einladungsnachverfolgung", icon: "UserPlus", description: "Wer hat wen eingeladen – mit Rangliste und Fake-Erkennung.", schema: invitesSchema },
  polls: { label: "Umfragen", icon: "Vote", description: "Umfragen mit Live-Ergebnis, Mehrfachauswahl und Enddatum.", schema: pollsSchema },
  embeds: { label: "Embed-Nachrichten", icon: "PanelsTopLeft", description: "Gestaltete Nachrichten erstellen, senden und später bearbeiten.", schema: embedsSchema },
  statsChannels: { label: "Statistik-Kanäle", icon: "ChartNoAxesColumn", description: "Sprachkanäle, deren Name live Zahlen anzeigt (Mitglieder, Tickets …).", schema: statsChannelsSchema },
  tempChannels: { label: "Temporäre Kanäle", icon: "AudioLines", description: "„Join to create“: eigener Sprachkanal, der sich selbst wieder löscht.", schema: tempChannelsSchema },
  social: { label: "Social-Media-Benachrichtigungen", icon: "Radio", description: "Neue YouTube-Videos, Twitch-Streams, Instagram-Beiträge, TikToks und RSS-Beiträge automatisch posten.", schema: socialSchema },
  antiRaid: { label: "Anti-Raid & Spam-Schutz", icon: "ShieldExclamationPoint", description: "Raid-Erkennung mit Lockdown, Kontoalter-Filter, Spam- und Mention-Schutz.", schema: antiRaidSchema },
  waitingRoom: { label: "Support-Warteraum", icon: "Headphones", description: "Warteschleife mit Musik, Team-Benachrichtigung und Übernahme per Klick.", schema: waitingRoomSchema },
  captcha: { label: "Captcha-Verifizierung", icon: "ScanFace", description: "Neue Mitglieder bestätigen per Bild-Captcha, dass sie Menschen sind.", schema: captchaSchema },
} as const;

export type ModuleKey = keyof typeof MODULES;
export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];
export type ModuleConfig<K extends ModuleKey> = z.output<(typeof MODULES)[K]["schema"]>;

export function isModuleKey(v: string): v is ModuleKey {
  return v in MODULES;
}

/** Gespeicherte (evtl. ältere) Konfiguration robust lesen – fehlende Felder werden mit Standardwerten ergänzt. */
export function parseModuleConfig<K extends ModuleKey>(key: K, raw: unknown): ModuleConfig<K> {
  const schema = MODULES[key].schema as unknown as z.ZodType<ModuleConfig<K>>;
  const r = schema.safeParse(raw ?? {});
  return r.success ? r.data : (schema.parse({}) as ModuleConfig<K>);
}

/** Platzhalter in Vorlagen ersetzen ({user}, {server} …). Unbekannte bleiben stehen. */
export function fillTemplate(tpl: string, vars: Record<string, string | number | null | undefined>) {
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] === undefined || vars[k] === null ? m : String(vars[k])));
}

export const STAT_PLACEHOLDERS = ["members", "humans", "bots", "boosts", "channels", "roles", "openTickets", "team"] as const;
