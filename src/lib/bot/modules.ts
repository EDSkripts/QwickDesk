/**
 * Bot-Module: Katalog + Konfigurationsschemas.
 * Gemeinsam genutzt von Web (Validierung beim Speichern) und Bot (Laufzeit-Konfiguration).
 * Kein "server-only" – wird auch vom Bot-Prozess importiert.
 */
import { z } from "zod";
import { t, tb } from "@/lib/i18n";
import { defaultSupportHours, supportDaySchema } from "@/lib/support-hours";
import { isYouTubeEntry, normalizeYouTubeUrl } from "@/lib/youtube";
import { EXAMPLE_STATION, normalizeStationUrl } from "@/lib/radio";

const id = z.string().regex(/^\d{17,20}$/);
const optId = z.string().regex(/^\d{17,20}$/).nullable().default(null);
const ids = z.array(id).max(50).default([]);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#3f90ff");
const text = (max: number, def = "") => z.string().max(max).default(() => (def ? tb(def) : ""));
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
  /** Willkommenskarte: als Bild gerendert (Avatar, Name, Mitgliedsnummer). */
  card: z.object({
    enabled: z.boolean().default(false),
    title: text(120, "{username} ist dem Server gerade beigetreten"),
    subtitle: text(120, "Mitglied #{memberCount}"),
    font: z.enum(["sans", "serif", "mono"]).default("sans"),
    textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#ffffff"),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#ffffff"),
    backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#000000"),
    overlayColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0d0d0d"),
    overlayOpacity: z.number().int().min(0).max(100).default(85),
    backgroundAssetId: z.string().nullable().default(null),
    stripes: z.boolean().default(true),
    /** Verzierung: Lichtstreifen oder Streifen links und rechts */
    decor: z.enum(["streak", "stripes"]).default("streak"),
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
    allowedDomains: z.array(z.string().max(100)).max(100).default(["youtube.com", "youtu.be"]),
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

export const suggestionsSchema = z.object({
  /** Kanal, in dem Vorschläge gepostet werden */
  channelId: optId,
  /** Zu jedem Vorschlag einen Diskussions-Thread öffnen */
  createThread: z.boolean().default(true),
  /** Normale Nachrichten im Vorschlagskanal automatisch in Vorschläge umwandeln */
  convertMessages: z.boolean().default(true),
  /** Wartezeit zwischen zwei Vorschlägen derselben Person (Minuten) */
  cooldownMin: z.number().int().min(0).max(1440).default(10),
  minLength: z.number().int().min(0).max(500).default(20),
  /** Ersteller per DM über Entscheidungen informieren */
  dmAuthor: z.boolean().default(true),
  /** Rollen, die in Discord über Vorschläge entscheiden dürfen (zusätzlich Bot-Rechte im Dashboard) */
  managerRoleIds: ids,
  /** Anleitung mit Knopf „Vorschlag einreichen“ – steht immer als letzte Nachricht im Kanal */
  guideTitle: text(100, "💡 Vorschläge"),
  guideText: text(1500, "Du hast eine Idee für unseren Server? Wir freuen uns drauf!\n\n**So geht’s:**\n**1.** Klick unten auf **„💡 Vorschlag einreichen“**.\n**2.** Gib einen kurzen Titel ein und beschreibe deine Idee.\n**3.** Die Community stimmt mit 👍 / 👎 ab. Unter jedem Vorschlag gibt es einen Thread zum Diskutieren.\n**4.** Das Team nimmt den Vorschlag an oder lehnt ihn ab – du bekommst Bescheid.\n\nDeinen eigenen Vorschlag kannst du über **„✏️ Bearbeiten“** ändern, solange das Team noch nicht entschieden hat."),
  guideButton: text(80, "Vorschlag einreichen"),
  keepGuideAtBottom: z.boolean().default(true),
  /** Formular (Discord-Fenster): Discord erlaubt max. 45 Zeichen für Überschrift und Feldnamen */
  formTitle: text(45, "Neuer Vorschlag"),
  titleLabel: text(45, "Kurzer Titel"),
  titlePlaceholder: text(100, "z. B. Eigener Kanal für Mod-Showcases"),
  contentLabel: text(45, "Beschreibung"),
  contentPlaceholder: text(100, "Was genau schlägst du vor und warum wäre das gut für den Server?"),
  /** Ersteller dürfen ihren Vorschlag bearbeiten, solange er nicht entschieden ist */
  allowAuthorEdit: z.boolean().default(true),
});

export const reviewsSchema = z.object({
  /** Kanal mit dem Bewertungs-Panel und den Bewertungen */
  channelId: optId,
  panelTitle: text(100, "⭐ Bewerte unseren Server"),
  panelText: text(1000, "Wie zufrieden bist du mit unserem Server und unserem Support? Wähle unten 1 bis 5 Sterne und schreib uns kurz, was dir gefällt – oder was wir besser machen können."),
  /** Mindestlänge des Kommentars */
  minLength: z.number().int().min(0).max(500).default(10),
  /** Eigene Bewertung später ändern dürfen (sonst nur einmal bewerten) */
  allowEdit: z.boolean().default(true),
  /** Panel nach jeder Bewertung ans Kanalende verschieben, damit die Buttons immer unten stehen */
  keepPanelAtBottom: z.boolean().default(true),
  /** Rollen, die Bewertungen in Discord nicht abgeben dürfen (z. B. Team) */
  blockedRoleIds: ids,
});

export const applicationsSchema = z.object({
  /** Kanal, in dem das Bewerbungs-Panel mit dem Knopf „Jetzt bewerben“ steht */
  channelId: optId,
  panelTitle: text(256, "📋 Bewirb dich bei uns"),
  panelText: text(1500, "Du möchtest Teil unseres Teams werden? Wir freuen uns auf dich!\n\n**So geht’s:**\n**1.** Klick unten auf **„Jetzt bewerben“**.\n**2.** Wähle die Position, für die du dich bewirbst.\n**3.** Beantworte die Fragen im Formular – bei vielen Fragen in mehreren Schritten.\n**4.** Das Team meldet sich bei dir. Den Stand siehst du jederzeit mit **/bewerbung-status**."),
  panelButton: text(80, "Jetzt bewerben"),
  /** Offene Positionen im Panel auflisten */
  showPositions: z.boolean().default(true),
  color,
});

/** Status-Panel: Live-Status von QwickDesk als Einbettung mit Knopf zur Statusseite */
export const statusPanelSchema = z.object({
  channelId: optId,
  /** Kanal für angekündigte Wartungsarbeiten (eine Nachricht pro Wartung, wird bei Änderungen bearbeitet) */
  maintenanceChannelId: optId,
});

export const statsChannelsSchema = z.object({
  intervalMin: z.number().int().min(10).max(1440).default(10),
  channels: z.array(z.object({
    id: uid,
    channelId: id,
    template: z.string().min(1).max(90),
  })).max(10).default([]),
  /** Rollenzähler: Mitglieder mit einer Rolle zählen – höchstens 8, einer pro Rolle */
  roleCounters: z.array(z.object({
    id: uid,
    channelId: id,
    roleId: id,
    template: z.string().min(1).max(90).default("{role}: {count}"),
  })).max(8).default([])
    .refine((list) => new Set(list.map((r) => r.roleId)).size === list.length, "Pro Rolle ist nur ein Rollenzähler möglich"),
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
  /** off = immer geöffnet, tickets = Supportzeiten des Ticket-Panels, custom = eigene Zeiten */
  hoursMode: z.enum(["off", "tickets", "custom"]).default("off"),
  hours: z.array(supportDaySchema).length(7).default(defaultSupportHours),
  /** Musik außerhalb der Öffnungszeiten; leer = normale Playlist */
  closedPlaylist: z.array(z.string()).max(50).default([]),
  closedNotify: z.boolean().default(false),
  closedDmMessage: text(500, "Unser Support ist gerade nicht besetzt – wir sind {next} wieder für dich da. Du kannst gern warten oder ein Ticket eröffnen. 🌙"),
});

/** Playlist-Eintrag des Musik-Bots: ID eines hochgeladenen Titels oder ein YouTube-Link (einheitliche Form). */
const musicEntry = z.string().max(200).refine(
  (e) => (e.startsWith("http") ? isYouTubeEntry(e) && normalizeYouTubeUrl(e) === e : /^[a-z0-9]{10,40}$/i.test(e)),
  "Ungültiger Playlist-Eintrag",
);

const stationEntry = z.string().max(300).refine((e) => normalizeStationUrl(e) === e, "Ungültiger Radio-Sender");

export const musicSchema = z.object({
  voiceChannelId: optId,
  /** Was läuft: eigene Playlist oder Radio */
  source: z.enum(["playlist", "radio"]).default("playlist"),
  /** Radio-Sender (radio.de-Seite oder direkte Stream-Adresse); „Überspringen“ wechselt zum nächsten Sender */
  stations: z.array(stationEntry).max(25).default([EXAMPLE_STATION]),
  /** Lauter/Leiser-Knöpfe unter „Jetzt läuft“ im Chat */
  volumeInChat: z.boolean().default(true),
  playlist: z.array(musicEntry).max(200).default([]),
  volume: z.number().int().min(1).max(100).default(40),
  shuffle: z.boolean().default(true),
  /** nur spielen, wenn jemand im Kanal ist – spart Ressourcen */
  onlyWithListeners: z.boolean().default(true),
  /** Status des Musik-Bots: zeigt den aktuellen Titel */
  showNowPlaying: z.boolean().default(true),
  /** „Jetzt läuft“ mit Überspringen-Knopf im Chat des Sprachkanals */
  announceInChat: z.boolean().default(true),
  /** Wer überspringen darf (leer = jeder, der im Kanal ist) */
  skipRoleIds: ids,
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

/** Server-Log: Ereignisse, die der Bot in den Log- bzw. Moderator-Kanal schreibt. */
export const LOG_EVENT_GROUPS = [
  { key: "moderation", get label() { return t("Moderations-Ereignisse"); }, mod: true, events: [
    { key: "memberTimeout", get label() { return t("Mitglied stummgeschaltet"); }, def: true },
    { key: "memberTimeoutRemove", get label() { return t("Stummschaltung des Mitglieds aufgehoben"); }, def: true },
    { key: "modBan", get label() { return t("Moderations-Bann"); }, def: true },
    { key: "modUnban", get label() { return t("Moderations-Entbannung"); }, def: true },
    { key: "memberKick", get label() { return t("Mitglied gekickt"); }, def: true },
    { key: "honeypot", get label() { return t("Honeypot ausgelöst"); }, def: true },
  ] },
  { key: "messages", get label() { return t("Nachrichten-Ereignisse"); }, events: [
    { key: "messageUpdate", get label() { return t("Nachricht aktualisiert"); }, def: false },
    { key: "messageDelete", get label() { return t("Nachricht gelöscht"); }, def: true },
    { key: "inviteCreate", get label() { return t("Einladung erstellt"); }, def: false },
  ] },
  { key: "members", get label() { return t("Mitglieder-Ereignisse"); }, events: [
    { key: "nicknameChange", get label() { return t("Spitzname geändert"); }, def: false },
    { key: "memberBan", get label() { return t("Mitglied gebannt"); }, def: true },
    { key: "memberJoin", get label() { return t("Mitglied ist dem Server beigetreten"); }, def: false },
    { key: "memberLeave", get label() { return t("Mitglied hat den Server verlassen"); }, def: false },
    { key: "memberUnban", get label() { return t("Mitglied entbannt"); }, def: true },
    { key: "userUpdate", get label() { return t("Benutzer aktualisiert (Name, Avatar)"); }, def: true },
  ] },
  { key: "roles", get label() { return t("Rollen-Ereignisse"); }, events: [
    { key: "roleCreate", get label() { return t("Rolle erstellt"); }, def: true },
    { key: "roleUpdate", get label() { return t("Rolle aktualisiert"); }, def: true },
    { key: "roleDelete", get label() { return t("Rolle gelöscht"); }, def: true },
    { key: "memberRoles", get label() { return t("Rollen des Mitglieds geändert"); }, def: true },
  ] },
  { key: "voice", get label() { return t("Sprachkanal-Ereignisse"); }, events: [
    { key: "voiceJoin", get label() { return t("Mitglied ist dem Sprachkanal beigetreten"); }, def: false },
    { key: "voiceLeave", get label() { return t("Mitglied hat den Sprachkanal verlassen"); }, def: false },
    { key: "voiceMove", get label() { return t("Mitglied hat den Sprachkanal gewechselt"); }, def: false },
  ] },
  { key: "server", get label() { return t("Server-Ereignisse"); }, events: [
    { key: "guildUpdate", get label() { return t("Server bearbeitet"); }, def: true },
    { key: "emojisUpdate", get label() { return t("Emojis aktualisiert"); }, def: true },
  ] },
  { key: "channels", get label() { return t("Kanal-Ereignisse"); }, events: [
    { key: "channelCreate", get label() { return t("Kanal erstellt"); }, def: true },
    { key: "channelUpdate", get label() { return t("Kanal aktualisiert"); }, def: true },
    { key: "channelDelete", get label() { return t("Kanal gelöscht"); }, def: true },
  ] },
] as const;
export type LogEventKey = (typeof LOG_EVENT_GROUPS)[number]["events"][number]["key"];
export const LOG_EVENT_KEYS = LOG_EVENT_GROUPS.flatMap((g) => g.events.map((e) => e.key)) as LogEventKey[];
export const MOD_LOG_EVENTS = new Set<LogEventKey>(LOG_EVENT_GROUPS[0].events.map((e) => e.key));

export const serverLogSchema = z.object({
  channelId: optId,
  modChannelId: optId,
  events: z.object(Object.fromEntries(LOG_EVENT_GROUPS.flatMap((g) => g.events.map((e) => [e.key, z.boolean().default(e.def)]))) as Record<LogEventKey, z.ZodDefault<z.ZodBoolean>>).prefault({}),
  ignoredChannelIds: ids,
  ignoreBots: z.boolean().default(true),
});

export const honeypotSchema = z.object({
  channelId: optId,
  action: z.enum(["BAN", "SOFTBAN", "KICK", "TIMEOUT"]).default("SOFTBAN"),
  deleteDays: z.number().int().min(0).max(7).default(1),
  timeoutMin: z.number().int().min(1).max(40320).default(1440),
  exemptRoleIds: ids,
  warning: z.boolean().default(true),
  warningText: text(1000, "⚠️ **Nicht in diesen Kanal schreiben!**\nDieser Kanal ist eine Falle für Spam-Bots. Wer hier etwas schreibt, wird automatisch vom Server entfernt."),
});

/** Eingeschränkte Kanäle: nur Bilder / Videos / Befehle erlaubt, alles andere wird gelöscht. */
export const restrictedChannelsSchema = z.object({
  channels: z.array(z.object({
    id: uid,
    channelId: optId,
    commands: z.boolean().default(false),
    images: z.boolean().default(true),
    videos: z.boolean().default(false),
  })).max(25).default([]),
  /** Zeichen, mit denen Befehls-Nachrichten beginnen (z. B. „!“) */
  commandPrefixes: z.string().max(20).default("!"),
  dmAuthor: z.boolean().default(true),
  replyInChannel: z.boolean().default(false),
  /** Sekunden, nach denen die Antwort im Kanal wieder verschwindet */
  replyDeleteAfter: z.number().int().min(3).max(120).default(8),
  message: text(500, "Deine Nachricht in {channel} wurde gelöscht: Dort sind nur {allowed} erlaubt."),
  exemptRoleIds: ids,
  /** Team mit „Nachrichten verwalten“ darf immer schreiben */
  exemptStaff: z.boolean().default(true),
});

export const AI_MODELS = {
  "claude-opus-5-5": { get label() { return t("Claude Opus 5.5 (beste Qualität)"); }, input: 4, output: 20, cacheRead: 0.2 },
  "claude-sonnet-5-5": { get label() { return t("Claude Sonnet 5.5 (schnell, günstiger)"); }, input: 2, output: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { get label() { return t("Claude Haiku 5.5 (am günstigsten)"); }, input: 0.1, output: 0.5, cacheRead: 0.01 },
} as const;
export type AiModel = keyof typeof AI_MODELS;

export const aiSchema = z.object({
  name: text(60, "QwickDesk"),
  model: z.enum(Object.keys(AI_MODELS) as [AiModel, ...AiModel[]]).default("claude-opus-5-5"),
  effort: z.enum(["low", "medium", "high"]).default("low"),
  instructions: text(4000, "Du bist der hilfsbereite Assistent dieses Discord-Servers. Antworte freundlich, kurz und auf Deutsch. Nutze zuerst das hinterlegte Wissen. Wenn du etwas nicht sicher weißt, sag das ehrlich und verweise auf ein Support-Ticket."),
  slashCommand: z.boolean().default(true),
  answerOnMention: z.boolean().default(true),
  channelIds: ids,
  allowedRoleIds: ids,
  contextMessages: z.number().int().min(0).max(20).default(6),
  webSearch: z.boolean().default(false),
  allowedDomains: z.array(z.string().max(100)).max(30).default([]),
  maxSearches: z.number().int().min(1).max(10).default(3),
  cooldownSec: z.number().int().min(0).max(600).default(15),
  dailyLimit: z.number().int().min(0).max(1000).default(30),
  maxAnswerChars: z.number().int().min(200).max(4000).default(1800),
});

// ───────────── Katalog ─────────────

export const MODULES = {
  welcome: { get label() { return t("Begrüßung & Abschied"); }, icon: "HandHeart", get description() { return t("Willkommens- und Abschiedsnachrichten, DM an neue Mitglieder, Rollen beim Beitritt."); }, schema: welcomeSchema },
  reactionRoles: { get label() { return t("Reaktionsrollen"); }, icon: "MousePointerClick", get description() { return t("Rollen per Button, Auswahlmenü oder Reaktion selbst vergeben."); }, schema: z.object({}) },
  moderation: { label: "Moderation", icon: "Gavel", get description() { return t("Verwarnungen, Timeouts, Kicks, Bans mit Fallakte, Eskalation und Wortfilter."); }, schema: moderationSchema },
  automations: { get label() { return t("Automatisierungen"); }, icon: "Workflow", get description() { return t("Auto-Antworten auf Schlüsselwörter und geplante Nachrichten."); }, schema: automationsSchema },
  customCommands: { get label() { return t("Benutzerdefinierte Befehle"); }, icon: "SquareTerminal", get description() { return t("Eigene Slash-Befehle mit Text- oder Embed-Antwort."); }, schema: customCommandsSchema },
  invites: { get label() { return t("Einladungsnachverfolgung"); }, icon: "UserPlus", get description() { return t("Wer hat wen eingeladen – mit Rangliste und Fake-Erkennung."); }, schema: invitesSchema },
  polls: { get label() { return t("Umfragen"); }, icon: "Vote", get description() { return t("Umfragen mit Live-Ergebnis, Mehrfachauswahl und Enddatum."); }, schema: pollsSchema },
  suggestions: { get label() { return t("Vorschläge"); }, icon: "Lightbulb", get description() { return t("Mitglieder reichen Ideen ein, die Community stimmt mit 👍/👎 ab, das Team entscheidet."); }, schema: suggestionsSchema },
  applications: { get label() { return t("Bewerbungen"); }, icon: "ClipboardList", get description() { return t("Bewerbungen direkt in Discord: Panel mit Knopf „Jetzt bewerben“, Formular und Bearbeitung im Dashboard – ganz ohne eigene Webseite."); }, schema: applicationsSchema },
  statusPanel: { get label() { return t("Status-Panel"); }, icon: "Radio", get description() { return t("Zeigt den Live-Status von QwickDesk dauerhaft in einem Kanal – mit Knopf zur Statusseite."); }, schema: statusPanelSchema },
  reviews: { get label() { return t("Bewertungen"); }, icon: "Star", get description() { return t("Mitglieder bewerten deinen Server mit 1–5 Sternen und Kommentar – mit Durchschnitt und Verteilung."); }, schema: reviewsSchema },
  embeds: { get label() { return t("Embed-Nachrichten"); }, icon: "PanelsTopLeft", get description() { return t("Gestaltete Nachrichten erstellen, senden und später bearbeiten."); }, schema: embedsSchema },
  statsChannels: { get label() { return t("Statistik-Kanäle"); }, icon: "ChartNoAxesColumn", get description() { return t("Sprachkanäle, deren Name live Zahlen anzeigt (Mitglieder, Tickets …)."); }, schema: statsChannelsSchema },
  tempChannels: { get label() { return t("Temporäre Kanäle"); }, icon: "AudioLines", get description() { return t("„Join to create“: eigener Sprachkanal, der sich selbst wieder löscht."); }, schema: tempChannelsSchema },
  social: { get label() { return t("Social-Media-Benachrichtigungen"); }, icon: "Radio", get description() { return t("Neue YouTube-Videos, Twitch-Streams, Instagram-Beiträge, TikToks und RSS-Beiträge automatisch posten."); }, schema: socialSchema },
  antiRaid: { get label() { return t("Anti-Raid & Spam-Schutz"); }, icon: "ShieldExclamationPoint", get description() { return t("Raid-Erkennung mit Lockdown, Kontoalter-Filter, Spam- und Mention-Schutz."); }, schema: antiRaidSchema },
  waitingRoom: { get label() { return t("Support-Warteraum"); }, icon: "Headphones", get description() { return t("Warteschleife mit Musik, Team-Benachrichtigung und Übernahme per Klick."); }, schema: waitingRoomSchema },
  serverLog: { get label() { return t("Server-Log & Moderator-Kanal"); }, icon: "ScrollText", get description() { return t("Protokolliert Nachrichten, Mitglieder, Rollen, Kanäle und Moderation in eigene Log-Kanäle."); }, schema: serverLogSchema },
  restrictedChannels: { get label() { return t("Eingeschränkte Kanäle"); }, icon: "ImagePlay", get description() { return t("Kanäle nur für Bilder, Videos oder Befehle – alles andere löscht der Bot automatisch."); }, schema: restrictedChannelsSchema },
  honeypot: { get label() { return t("Honeypot-Moderator"); }, icon: "Bug", get description() { return t("Fallen-Kanal für Spam-Bots: Wer dort schreibt, wird automatisch entfernt."); }, schema: honeypotSchema },
  ai: { label: "KI-Assistent", icon: "Sparkles", get description() { return t("Beantwortet Fragen im Discord mit eurem Wissen und optional mit Websuche."); }, schema: aiSchema },
  music: { get label() { return t("Musik-Bot"); }, icon: "Music", get description() { return t("Separater Bot, der in einem Sprachkanal eure Playlist in Dauerschleife spielt."); }, schema: musicSchema },
  captcha: { get label() { return t("Captcha-Verifizierung"); }, icon: "ScanFace", get description() { return t("Neue Mitglieder bestätigen per Bild-Captcha, dass sie Menschen sind."); }, schema: captchaSchema },
} as const;

export type ModuleKey = keyof typeof MODULES;
export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];
/** Module der Bot-Einstellungen. Musik-Bot und Status-Panel haben eigene Bereiche im Dashboard; Bewerbungen verlinkt auf /applications. */
export const BOT_MODULE_KEYS = MODULE_KEYS.filter((k) => k !== "music" && k !== "statusPanel");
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

export const STAT_PLACEHOLDERS = ["members", "humans", "bots", "online", "onlinePeak", "boosts", "textChannels", "voiceChannels", "channels", "roles", "openTickets", "team"] as const;

/** Standard-Zähler zur Auswahl im Dashboard (Vorlage wird in den Kanalnamen geschrieben). */
export const STAT_PRESETS = [
  { key: "members", get label() { return t("Mitglieder"); }, get template() { return t("👥 Mitglieder: {members}"); } },
  { key: "humans", get label() { return t("Menschen"); }, get template() { return t("🧑 Menschen: {humans}"); } },
  { key: "bots", label: "Bots", template: "🤖 Bots: {bots}" },
  { key: "online", get label() { return t("Online-Mitglieder"); }, template: "🟢 Online: {online}" },
  { key: "onlinePeak", get label() { return t("Online-Höchstwert"); }, get template() { return t("📈 Online-Rekord: {onlinePeak}"); } },
  { key: "boosts", label: "Boosts", template: "🚀 Boosts: {boosts}" },
  { key: "textChannels", get label() { return t("Textkanäle"); }, get template() { return t("💬 Textkanäle: {textChannels}"); } },
  { key: "voiceChannels", get label() { return t("Sprachkanäle"); }, get template() { return t("🔊 Sprachkanäle: {voiceChannels}"); } },
  { key: "channels", get label() { return t("Kanäle insgesamt"); }, get template() { return t("📁 Kanäle: {channels}"); } },
  { key: "roles", get label() { return t("Rollen insgesamt"); }, get template() { return t("🏷️ Rollen: {roles}"); } },
  { key: "openTickets", get label() { return t("Offene Tickets"); }, get template() { return t("🎫 Offene Tickets: {openTickets}"); } },
  { key: "team", get label() { return t("Teammitglieder"); }, template: "🛡️ Team: {team}" },
] as const;
