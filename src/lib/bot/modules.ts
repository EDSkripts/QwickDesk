/**
 * Bot-Module: Katalog + Konfigurationsschemas.
 * Gemeinsam genutzt von Web (Validierung beim Speichern) und Bot (Laufzeit-Konfiguration).
 * Kein "server-only" – wird auch vom Bot-Prozess importiert.
 */
import { z } from "zod";
import { defaultSupportHours, supportDaySchema } from "@/lib/support-hours";
import { isYouTubeEntry, normalizeYouTubeUrl } from "@/lib/youtube";
import { EXAMPLE_STATION, normalizeStationUrl } from "@/lib/radio";

const id = z.string().regex(/^\d{17,20}$/);
const optId = z.string().regex(/^\d{17,20}$/).nullable().default(null);
const ids = z.array(id).max(50).default([]);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#e6e6e6");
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
    /** Verzierung: Lichtstreifen wie im maavim-Logo oder Streifen links und rechts */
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
  guideTitle: text(100, "💡 Vorschläge für Maavim Modding"),
  guideText: text(1500, "Du hast eine Idee für unsere Mods, Skripte oder den Server? Wir freuen uns drauf!\n\n**So geht’s:**\n**1.** Klick unten auf **„💡 Vorschlag einreichen“**.\n**2.** Gib einen kurzen Titel ein und beschreibe deine Idee.\n**3.** Die Community stimmt mit 👍 / 👎 ab. Unter jedem Vorschlag gibt es einen Thread zum Diskutieren.\n**4.** Das Team nimmt den Vorschlag an oder lehnt ihn ab – du bekommst Bescheid.\n\nDeinen eigenen Vorschlag kannst du über **„✏️ Bearbeiten“** ändern, solange das Team noch nicht entschieden hat."),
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
  panelTitle: z.string().max(100).default("⭐ Bewerte Maavim Modding"),
  panelText: z.string().max(1000).default("Wie zufrieden bist du mit unseren Mods, Skripten und unserem Support? Wähle unten 1 bis 5 Sterne und schreib uns kurz, was dir gefällt – oder was wir besser machen können."),
  /** Mindestlänge des Kommentars */
  minLength: z.number().int().min(0).max(500).default(10),
  /** Eigene Bewertung später ändern dürfen (sonst nur einmal bewerten) */
  allowEdit: z.boolean().default(true),
  /** Panel nach jeder Bewertung ans Kanalende verschieben, damit die Buttons immer unten stehen */
  keepPanelAtBottom: z.boolean().default(true),
  /** Rollen, die Bewertungen in Discord nicht abgeben dürfen (z. B. Team) */
  blockedRoleIds: ids,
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
  { key: "moderation", label: "Moderations-Ereignisse", mod: true, events: [
    { key: "memberTimeout", label: "Mitglied stummgeschaltet", def: true },
    { key: "memberTimeoutRemove", label: "Stummschaltung des Mitglieds aufgehoben", def: true },
    { key: "modBan", label: "Moderations-Bann", def: true },
    { key: "modUnban", label: "Moderations-Entbannung", def: true },
    { key: "memberKick", label: "Mitglied gekickt", def: true },
    { key: "honeypot", label: "Honeypot ausgelöst", def: true },
  ] },
  { key: "messages", label: "Nachrichten-Ereignisse", events: [
    { key: "messageUpdate", label: "Nachricht aktualisiert", def: false },
    { key: "messageDelete", label: "Nachricht gelöscht", def: true },
    { key: "inviteCreate", label: "Einladung erstellt", def: false },
  ] },
  { key: "members", label: "Mitglieder-Ereignisse", events: [
    { key: "nicknameChange", label: "Spitzname geändert", def: false },
    { key: "memberBan", label: "Mitglied gebannt", def: true },
    { key: "memberJoin", label: "Mitglied ist dem Server beigetreten", def: false },
    { key: "memberLeave", label: "Mitglied hat den Server verlassen", def: false },
    { key: "memberUnban", label: "Mitglied entbannt", def: true },
    { key: "userUpdate", label: "Benutzer aktualisiert (Name, Avatar)", def: true },
  ] },
  { key: "roles", label: "Rollen-Ereignisse", events: [
    { key: "roleCreate", label: "Rolle erstellt", def: true },
    { key: "roleUpdate", label: "Rolle aktualisiert", def: true },
    { key: "roleDelete", label: "Rolle gelöscht", def: true },
    { key: "memberRoles", label: "Rollen des Mitglieds geändert", def: true },
  ] },
  { key: "voice", label: "Sprachkanal-Ereignisse", events: [
    { key: "voiceJoin", label: "Mitglied ist dem Sprachkanal beigetreten", def: false },
    { key: "voiceLeave", label: "Mitglied hat den Sprachkanal verlassen", def: false },
    { key: "voiceMove", label: "Mitglied hat den Sprachkanal gewechselt", def: false },
  ] },
  { key: "server", label: "Server-Ereignisse", events: [
    { key: "guildUpdate", label: "Server bearbeitet", def: true },
    { key: "emojisUpdate", label: "Emojis aktualisiert", def: true },
  ] },
  { key: "channels", label: "Kanal-Ereignisse", events: [
    { key: "channelCreate", label: "Kanal erstellt", def: true },
    { key: "channelUpdate", label: "Kanal aktualisiert", def: true },
    { key: "channelDelete", label: "Kanal gelöscht", def: true },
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
  "claude-opus-5-5": { label: "Claude Opus 5.5 (beste Qualität)", input: 4, output: 20, cacheRead: 0.2 },
  "claude-sonnet-5-5": { label: "Claude Sonnet 5.5 (schnell, günstiger)", input: 2, output: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": { label: "Claude Haiku 5.5 (am günstigsten)", input: 0.1, output: 0.5, cacheRead: 0.01 },
} as const;
export type AiModel = keyof typeof AI_MODELS;
export const DEFAULT_LOCAL_MODEL = "qwen2.5:7b-instruct";
export const DEFAULT_EMBED_MODEL = "bge-m3";

export const aiSchema = z.object({
  name: text(60, "Maavim-Modding-Bot"),
  model: z.enum(Object.keys(AI_MODELS) as [AiModel, ...AiModel[]]).default("claude-opus-5-5"),
  effort: z.enum(["low", "medium", "high"]).default("low"),
  instructions: text(4000, "Du bist der hilfsbereite Assistent des Maavim Modding Teams. Antworte freundlich, kurz und auf Deutsch. Nutze zuerst das hinterlegte Wissen. Wenn du etwas nicht sicher weißt, sag das ehrlich und verweise auf ein Support-Ticket."),
  slashCommand: z.boolean().default(true),
  answerOnMention: z.boolean().default(true),
  channelIds: ids,
  allowedRoleIds: ids,
  contextMessages: z.number().int().min(0).max(20).default(6),
  webSearch: z.boolean().default(false),
  allowedDomains: z.array(z.string().max(100)).max(30).default(["maavim-modding.com"]),
  maxSearches: z.number().int().min(1).max(10).default(3),
  cooldownSec: z.number().int().min(0).max(600).default(15),
  dailyLimit: z.number().int().min(0).max(1000).default(30),
  maxAnswerChars: z.number().int().min(200).max(4000).default(1800),

  // ── Eigene KI (lokales Modell über Ollama) ──
  /** claude = Claude-API, local = eigenes Modell auf dem Server */
  provider: z.enum(["claude", "local"]).default("claude"),
  localModel: z.string().trim().min(1).max(100).regex(/^[\w.:/-]+$/).default(DEFAULT_LOCAL_MODEL),
  embedModel: z.string().trim().min(1).max(100).regex(/^[\w.:/-]+$/).default(DEFAULT_EMBED_MODEL),
  /** Kontextfenster in Tokens – größer = mehr Wissen pro Frage, aber langsamer und mehr RAM */
  numCtx: z.number().int().min(1024).max(32768).default(4096),
  temperature: z.number().min(0).max(1.5).default(0.3),
  localTimeoutSec: z.number().int().min(15).max(600).default(180),
  /** Wie viele passende Wissens-Abschnitte pro Frage mitgeschickt werden */
  knowledgeChunks: z.number().int().min(1).max(12).default(5),
  /** Wenn das eigene Modell ausfällt: Frage an Claude weitergeben (braucht API-Schlüssel) */
  fallbackToClaude: z.boolean().default(false),

  // ── Tickets: KI liest mit und antwortet dem Ersteller ──
  ticketReply: z.boolean().default(false),
  /** Ticket-Kategorien (IDs aus NEXORA), leer = alle */
  ticketCategoryIds: z.array(z.string().min(1).max(40)).max(50).default([]),
  /** Höchstens so viele KI-Antworten pro Ticket */
  ticketMaxReplies: z.number().int().min(1).max(20).default(5),

  // ── Bewerbungen: KI antwortet dem Bewerber per Direktnachricht ──
  applicationDm: z.boolean().default(false),
  /** Bewerber dürfen dem Bot per DM Fragen zu Ablauf und Stand ihrer Bewerbung stellen */
  applicationDmReplies: z.boolean().default(false),
});

/** Vorschläge im Dashboard; Ollama-Namen (ollama.com/library). Klein genug für einen VPS ohne Grafikkarte. */
export const LOCAL_MODELS = [
  { id: "qwen2.5:7b-instruct", label: "Qwen 2.5 7B (empfohlen, gutes Deutsch, ~5 GB RAM)", ramGb: 5 },
  { id: "llama3.1:8b", label: "Llama 3.1 8B (~5,5 GB RAM)", ramGb: 5.5 },
  { id: "qwen2.5:3b-instruct", label: "Qwen 2.5 3B (schneller, einfacher, ~2,5 GB RAM)", ramGb: 2.5 },
  { id: "llama3.2:3b", label: "Llama 3.2 3B (schneller, einfacher, ~2,5 GB RAM)", ramGb: 2.5 },
] as const;
export const EMBED_MODELS = [
  { id: "bge-m3", label: "BGE-M3 (mehrsprachig, empfohlen, ~1,2 GB)" },
  { id: "nomic-embed-text", label: "Nomic Embed (klein, eher Englisch, ~0,3 GB)" },
] as const;

// ───────────── Katalog ─────────────

export const MODULES = {
  welcome: { label: "Begrüßung & Abschied", icon: "HandHeart", description: "Willkommens- und Abschiedsnachrichten, DM an neue Mitglieder, Rollen beim Beitritt.", schema: welcomeSchema },
  reactionRoles: { label: "Reaktionsrollen", icon: "MousePointerClick", description: "Rollen per Button, Auswahlmenü oder Reaktion selbst vergeben.", schema: z.object({}) },
  moderation: { label: "Moderation", icon: "Gavel", description: "Verwarnungen, Timeouts, Kicks, Bans mit Fallakte, Eskalation und Wortfilter.", schema: moderationSchema },
  automations: { label: "Automatisierungen", icon: "Workflow", description: "Auto-Antworten auf Schlüsselwörter und geplante Nachrichten.", schema: automationsSchema },
  customCommands: { label: "Benutzerdefinierte Befehle", icon: "SquareTerminal", description: "Eigene Slash-Befehle mit Text- oder Embed-Antwort.", schema: customCommandsSchema },
  invites: { label: "Einladungsnachverfolgung", icon: "UserPlus", description: "Wer hat wen eingeladen – mit Rangliste und Fake-Erkennung.", schema: invitesSchema },
  polls: { label: "Umfragen", icon: "Vote", description: "Umfragen mit Live-Ergebnis, Mehrfachauswahl und Enddatum.", schema: pollsSchema },
  suggestions: { label: "Vorschläge", icon: "Lightbulb", description: "Mitglieder reichen Ideen ein, die Community stimmt mit 👍/👎 ab, das Team entscheidet.", schema: suggestionsSchema },
  reviews: { label: "Bewertungen", icon: "Star", description: "Mitglieder bewerten Maavim Modding mit 1–5 Sternen und Kommentar – mit Durchschnitt und Verteilung.", schema: reviewsSchema },
  embeds: { label: "Embed-Nachrichten", icon: "PanelsTopLeft", description: "Gestaltete Nachrichten erstellen, senden und später bearbeiten.", schema: embedsSchema },
  statsChannels: { label: "Statistik-Kanäle", icon: "ChartNoAxesColumn", description: "Sprachkanäle, deren Name live Zahlen anzeigt (Mitglieder, Tickets …).", schema: statsChannelsSchema },
  tempChannels: { label: "Temporäre Kanäle", icon: "AudioLines", description: "„Join to create“: eigener Sprachkanal, der sich selbst wieder löscht.", schema: tempChannelsSchema },
  social: { label: "Social-Media-Benachrichtigungen", icon: "Radio", description: "Neue YouTube-Videos, Twitch-Streams, Instagram-Beiträge, TikToks und RSS-Beiträge automatisch posten.", schema: socialSchema },
  antiRaid: { label: "Anti-Raid & Spam-Schutz", icon: "ShieldExclamationPoint", description: "Raid-Erkennung mit Lockdown, Kontoalter-Filter, Spam- und Mention-Schutz.", schema: antiRaidSchema },
  waitingRoom: { label: "Support-Warteraum", icon: "Headphones", description: "Warteschleife mit Musik, Team-Benachrichtigung und Übernahme per Klick.", schema: waitingRoomSchema },
  serverLog: { label: "Server-Log & Moderator-Kanal", icon: "ScrollText", description: "Protokolliert Nachrichten, Mitglieder, Rollen, Kanäle und Moderation in eigene Log-Kanäle.", schema: serverLogSchema },
  restrictedChannels: { label: "Eingeschränkte Kanäle", icon: "ImagePlay", description: "Kanäle nur für Bilder, Videos oder Befehle – alles andere löscht der Bot automatisch.", schema: restrictedChannelsSchema },
  honeypot: { label: "Honeypot-Moderator", icon: "Bug", description: "Fallen-Kanal für Spam-Bots: Wer dort schreibt, wird automatisch entfernt.", schema: honeypotSchema },
  ai: { label: "KI-Assistent", icon: "Sparkles", description: "Beantwortet Fragen im Discord mit eurem Wissen und optional mit Websuche.", schema: aiSchema },
  music: { label: "Musik-Bot", icon: "Music", description: "Separater Bot, der in einem Sprachkanal eure Playlist in Dauerschleife spielt.", schema: musicSchema },
  captcha: { label: "Captcha-Verifizierung", icon: "ScanFace", description: "Neue Mitglieder bestätigen per Bild-Captcha, dass sie Menschen sind.", schema: captchaSchema },
} as const;

export type ModuleKey = keyof typeof MODULES;
export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];
/** Module des Haupt-Bots (der Musik-Bot hat einen eigenen Bereich im Dashboard). */
export const BOT_MODULE_KEYS = MODULE_KEYS.filter((k) => k !== "music");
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
  { key: "members", label: "Mitglieder", template: "👥 Mitglieder: {members}" },
  { key: "humans", label: "Menschen", template: "🧑 Menschen: {humans}" },
  { key: "bots", label: "Bots", template: "🤖 Bots: {bots}" },
  { key: "online", label: "Online-Mitglieder", template: "🟢 Online: {online}" },
  { key: "onlinePeak", label: "Online-Höchstwert", template: "📈 Online-Rekord: {onlinePeak}" },
  { key: "boosts", label: "Boosts", template: "🚀 Boosts: {boosts}" },
  { key: "textChannels", label: "Textkanäle", template: "💬 Textkanäle: {textChannels}" },
  { key: "voiceChannels", label: "Sprachkanäle", template: "🔊 Sprachkanäle: {voiceChannels}" },
  { key: "channels", label: "Kanäle insgesamt", template: "📁 Kanäle: {channels}" },
  { key: "roles", label: "Rollen insgesamt", template: "🏷️ Rollen: {roles}" },
  { key: "openTickets", label: "Offene Tickets", template: "🎫 Offene Tickets: {openTickets}" },
  { key: "team", label: "Teammitglieder", template: "🛡️ Team: {team}" },
] as const;
