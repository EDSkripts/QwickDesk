import "./env";
import { t } from "@/lib/i18n";
import { Client, Events, GatewayIntentBits, MessageFlags, Partials, type Interaction } from "discord.js";
import { db } from "@/lib/server/db";
import { recordError, recordEvent, SYSTEM_ACTOR } from "@/lib/server/events";
import { ctx, guildId, reloadSettings, resolveToken } from "./context";
import * as tickets from "./tickets";
import * as apps from "./applications";
import * as team from "./team";
import { processOutbox } from "./outbox";
import { botLog, heartbeat, refreshGuildCache } from "./sync";
import { onModulesReloaded, reloadModuleState } from "./modules/state";
import * as welcome from "./modules/welcome";
import * as rr from "./modules/reaction-roles";
import * as polls from "./modules/polls";
import * as suggestions from "./modules/suggestions";
import * as reviews from "./modules/reviews";
import * as applicationsPanel from "./modules/applications-panel";
import * as customCmds from "./modules/custom-commands";
import * as moderation from "./modules/moderation";
import * as antiRaid from "./modules/anti-raid";
import * as captcha from "./modules/captcha";
import * as automations from "./modules/automations";
import * as invites from "./modules/invites";
import * as stats from "./modules/stats";
import * as statusPanel from "./modules/status-panel";
import * as tempChannels from "./modules/temp-channels";
import * as social from "./modules/social";
import * as waitingRoom from "./modules/waiting-room";
import * as serverLog from "./modules/server-log";
import * as honeypot from "./modules/honeypot";
import * as restrictedChannels from "./modules/restricted-channels";
import * as ai from "./modules/ai";
import * as guildRegistry from "./guild-registry";

/**
 * QwickDesk Discord-Bot
 * Gateway-Intents: Guilds, GuildMessages, GuildMessageReactions, GuildModeration, GuildInvites, GuildVoiceStates
 * sowie die privilegierten MessageContent und GuildMembers (beide im Developer-Portal unter „Bot“ aktivieren).
 */
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions, GatewayIntentBits.GuildModeration, GatewayIntentBits.GuildInvites, GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildExpressions, // Emoji-Ereignisse für den Server-Log
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User, Partials.GuildMember],
});
ctx.client = client;

/**
 * Mehr-Server-Betrieb: Mehrere Prozesse können denselben Token nutzen (QwickDesk-Bot). Jeder Prozess
 * verarbeitet nur Ereignisse SEINES Servers – alles andere wird verworfen, damit sich nichts vermischt.
 * Die Server-Liste (Beitritt/Austritt) sieht nur der Hauptprozess.
 */
{
  const rawEmit = client.emit.bind(client) as (event: string, ...args: unknown[]) => boolean;
  const listEvents = new Set<string>([Events.GuildCreate, Events.GuildDelete, Events.GuildUpdate]);
  (client as unknown as { emit: typeof rawEmit }).emit = (event, ...args) => {
    const own = guildId();
    if (own && !(guildRegistry.isRegistry && listEvents.has(event))) {
      const gid = guildRegistry.guildOf(args[0]) ?? guildRegistry.guildOf(args[1]);
      if (gid && gid !== own) return false;
    }
    return rawEmit(event, ...args);
  };
}

const COMMANDS: Record<string, (i: import("discord.js").ChatInputCommandInteraction) => Promise<unknown>> = {
  ticket: async (i) => {
    const p = await tickets.buildPanel();
    return i.reply({ components: p.components, files: p.files, flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
  },
  "ticket-close": (i) => tickets.close(i, undefined, i.options.getString("reason")),
  "ticket-claim": (i) => tickets.claim(i),
  "ticket-add": (i) => tickets.participant(i, "add"),
  "ticket-remove": (i) => tickets.participant(i, "remove"),
  "ticket-transcript": (i) => tickets.transcriptCommand(i),
  apply: (i) => apps.startApplication(i),
  "application-status": (i) => apps.statusCommand(i),
  events: (i) => team.terminCommand(i),
  team: (i) => team.teamCommand(i),
  "team-info": (i) => team.teamInfoCommand(i),
  task: (i) => team.taskCommand(i),
  "system-status": (i) => team.systemStatusCommand(i),
  setup: (i) => team.setupCommand(i),
  poll: (i) => polls.command(i),
  suggest: (i) => suggestions.command(i),
  invites: (i) => invites.command(i),
  ask: (i) => ai.command(i),
  ...Object.fromEntries(moderation.MOD_COMMANDS.map((n) => [n, (i: import("discord.js").ChatInputCommandInteraction) => moderation.command(i)])),
};

async function route(i: Interaction) {
  if (i.guildId && guildId() && i.guildId !== guildId()) return; // nur der konfigurierte Server
  if (i.isChatInputCommand()) return COMMANDS[i.commandName] ? COMMANDS[i.commandName](i)
      : customCmds.handle(i).then(async (ok) => { if (!ok) await i.reply({ content: t("Dieser Befehl ist nicht mehr verfügbar."), flags: MessageFlags.Ephemeral }); });
  if (i.isAutocomplete()) return i.commandName === "task" ? team.taskAutocomplete(i) : i.respond([]);

  const [scope, action, a, b] = ("customId" in i ? i.customId : "").split(":");
  if (i.isStringSelectMenu()) {
    if (scope === "ticket" && action === "open") return tickets.onCategorySelected(i);
    if (scope === "app" && action === "position") return apps.onPositionSelected(i);
    if (scope === "rr" && action === "sel") return rr.onSelect(i, a!);
    if (scope === "sugg" && action === "status") return suggestions.onStatusSelected(i, a!);
  }
  if (i.isButton()) {
    if (scope === "rr" && action === "btn") return rr.onButton(i, a!, b!);
    if (scope === "poll" && action === "vote") return polls.onVote(i, a!, Number(b));
    if (scope === "sugg" && action === "vote") return suggestions.onVote(i, a!, b!);
    if (scope === "sugg" && action === "manage") return suggestions.onManage(i, a!);
    if (scope === "sugg" && action === "new") return suggestions.command(i);
    if (scope === "sugg" && action === "edit") return suggestions.onEdit(i, a!);
    if (scope === "sugg" && (action === "accept" || action === "reject")) return suggestions.onQuickDecision(i, a!, action === "accept" ? "ACCEPTED" : "REJECTED");
    if (scope === "rev" && action === "rate") return reviews.onRate(i, a!);
    if (scope === "captcha" && action === "start") return captcha.start(i);
    if (scope === "wait" && action === "take") return waitingRoom.take(i, a!);
    if (scope === "captcha" && action === "enter") return captcha.openModal(i, a!);
    if (scope === "ticket" && action === "claim") return tickets.claim(i, a);
    if (scope === "ticket" && action === "close") return tickets.askClose(i, a!);
    if (scope === "ticket" && action === "reopen") return tickets.reopen(i, a!);
    if (scope === "ticket" && action === "transcript") return tickets.transcriptCommand(i, a);
    if (scope === "ticket" && action === "rsvp") return tickets.onRsvp(i, a!, b!);
    if (scope === "app" && action === "start") return applicationsPanel.onStart(i);
    if (scope === "app" && action === "next") return apps.onNextStep(i, a!, Number(b));
    if (scope === "app" && (action === "accept" || action === "reject" || action === "review")) return apps.onDecisionButton(i, action, a!);
  }
  if (i.isModalSubmit()) {
    if (scope === "captcha" && action === "modal") return captcha.submit(i, a!);
    if (scope === "sugg" && action === "submit") return suggestions.onSubmit(i);
    if (scope === "rev" && action === "submit") return reviews.onSubmit(i, a!);
    if (scope === "sugg" && action === "decide") return suggestions.onDecision(i, a!, b!);
    if (scope === "sugg" && action === "editsave") return suggestions.onEditSubmit(i, a!);
    if (scope === "ticket" && action === "modal") return tickets.onTicketModal(i, a!);
    if (scope === "ticket" && action === "closemodal") return tickets.close(i, a, i.fields.getTextInputValue("reason") || null);
    if (scope === "app" && action === "modal") return apps.onApplicationModal(i, a!, Number(b));
    if (scope === "app" && action === "decide") return apps.onDecisionModal(i, a as "accept" | "reject", b!);
  }
}

client.on(Events.InteractionCreate, async (i) => {
  const t0 = Date.now();
  const label = i.isCommand() ? `/${i.commandName}` : "customId" in i ? i.customId.split(":").slice(0, 2).join(":") : String(i.type);
  if (i.isModalSubmit() || i.isButton()) console.log(`[bot] Interaktion ${label}`);
  try {
    await route(i);
    if ((i.isModalSubmit() || i.isButton()) && i.isRepliable() && !i.replied && !i.deferred) console.warn(`[bot] Interaktion ${label} ohne Antwort (${Date.now() - t0} ms)`);
  } catch (e) {
    await recordError("bot", e, `Interaktion ${i.isCommand() ? i.commandName : "customId" in i ? i.customId.split(":").slice(0, 2).join(":") : i.type}`);
    if (i.isRepliable()) {
      const msg = { content: t("Da ist etwas schiefgelaufen. Das Team wurde informiert."), ephemeral: true };
      await (i.deferred || i.replied ? i.followUp(msg) : i.reply(msg)).catch(() => undefined);
    }
  }
});

const inGuild = (id: string) => !guildId() || id === guildId();
client.on(Events.MessageCreate, (m) => void tickets.onMessage(m).catch((e) => recordError("bot", e, "Ticket-Nachricht synchronisieren")));
// Module: Honeypot → Filter → Spam-Schutz → Auto-Antworten → KI (bricht ab, sobald eine Stufe die Nachricht behandelt hat)
client.on(Events.MessageCreate, (m) => {
  if (!m.inGuild() || m.author.bot || !inGuild(m.guildId)) return;
  void (async () => {
    if (await honeypot.onMessage(m)) return;
    if (await restrictedChannels.onMessage(m)) return;
    if (await moderation.filterMessage(m)) return;
    if (await antiRaid.onMessage(m)) return;
    if (await suggestions.onMessage(m)) return;
    if (await automations.onMessage(m)) return;
    await ai.onMessage(m).catch((e) => recordError("bot", e, "KI-Assistent"));
  })().catch((e) => recordError("bot", e, "Nachrichten-Module"));
});
client.on(Events.MessageUpdate, (o, m) => {
  void tickets.onMessageUpdate(m).catch((e) => recordError("bot", e, "Ticket-Nachricht aktualisieren"));
  void serverLog.onMessageUpdate(o, m).catch((e) => recordError("bot", e, "Server-Log: Nachricht bearbeitet"));
});
client.on(Events.MessageDelete, (m) => {
  void tickets.onMessageDelete(m.id).catch(() => undefined);
  void serverLog.onMessageDelete(m).catch((e) => recordError("bot", e, "Server-Log: Nachricht gelöscht"));
});
// Server-Log: übrige Ereignisse
const logged = <A extends unknown[]>(what: string, fn: (...a: A) => Promise<unknown>) => (...a: A) => void fn(...a).catch((e) => recordError("bot", e, `Server-Log: ${what}`));
client.on(Events.GuildMemberUpdate, logged("Mitglied geändert", serverLog.onMemberUpdate));
client.on(Events.UserUpdate, logged("Benutzer geändert", serverLog.onUserUpdate));
client.on(Events.GuildBanAdd, logged("Bann", serverLog.onBanAdd));
client.on(Events.GuildBanRemove, logged("Entbannung", serverLog.onBanRemove));
client.on(Events.GuildRoleCreate, logged("Rolle erstellt", serverLog.onRoleCreate));
client.on(Events.GuildRoleUpdate, logged("Rolle geändert", serverLog.onRoleUpdate));
client.on(Events.GuildRoleDelete, logged("Rolle gelöscht", serverLog.onRoleDelete));
client.on(Events.GuildUpdate, logged("Server geändert", serverLog.onGuildUpdate));
// Server-Liste (Mehr-Server-Betrieb)
client.on(Events.GuildCreate, logged("Server beigetreten", (g) => guildRegistry.upsertGuild(g)));
client.on(Events.GuildDelete, logged("Server verlassen", (g) => guildRegistry.markLeft(g.id)));
client.on(Events.GuildUpdate, logged("Server-Liste", (_o, n) => guildRegistry.upsertGuild(n)));
client.on(Events.GuildEmojiCreate, logged("Emoji", (e) => serverLog.onEmoji("create", e)));
client.on(Events.GuildEmojiDelete, logged("Emoji", (e) => serverLog.onEmoji("delete", e)));
client.on(Events.GuildEmojiUpdate, logged("Emoji", (o, n) => serverLog.onEmoji("update", n, o)));
client.on(Events.ChannelCreate, logged("Kanal erstellt", serverLog.onChannelCreate));
// Auswahllisten im Dashboard aktuell halten: bei Kanal-/Rollenänderungen den Cache kurz verzögert neu laden
let guildCacheTimer: NodeJS.Timeout | null = null;
const scheduleGuildCache = (g?: { id: string } | null) => {
  if (g && guildId() && g.id !== guildId()) return;
  if (guildCacheTimer) clearTimeout(guildCacheTimer);
  guildCacheTimer = setTimeout(() => { guildCacheTimer = null; void refreshGuildCache().catch(() => undefined); }, 5_000);
};
const guildOf = (c: unknown) => (c && typeof c === "object" && "guild" in c ? (c as { guild: { id: string } | null }).guild : null);
client.on(Events.ChannelCreate, (c) => scheduleGuildCache(guildOf(c)));
client.on(Events.ChannelDelete, (c) => scheduleGuildCache(guildOf(c)));
client.on(Events.ChannelUpdate, (_o, c) => scheduleGuildCache(guildOf(c)));
client.on(Events.GuildRoleCreate, (r) => scheduleGuildCache(r.guild));
client.on(Events.GuildRoleDelete, (r) => scheduleGuildCache(r.guild));
client.on(Events.GuildRoleUpdate, (_o, r) => scheduleGuildCache(r.guild));
client.on(Events.ChannelUpdate, logged("Kanal geändert", serverLog.onChannelUpdate));
client.on(Events.ChannelDelete, logged("Kanal gelöscht", serverLog.onChannelDelete));
client.on(Events.ChannelDelete, (c) => void tickets.onChannelDelete(c.id).catch((e) => recordError("bot", e, "Ticketkanal gelöscht")));
client.on(Events.GuildMemberAdd, (m) => {
  if (!inGuild(m.guild.id)) return;
  void (async () => {
    if (await antiRaid.onMemberJoin(m)) return; // gekickt
    await invites.onMemberJoin(m).catch((e) => recordError("bot", e, "Einladung zuordnen"));
    const pending = await captcha.onMemberJoin(m);
    await welcome.onMemberJoin(m, { skipRoles: pending });
    await serverLog.onMemberJoin(m).catch((e) => recordError("bot", e, "Server-Log: Beitritt"));
  })().catch((e) => recordError("bot", e, "Mitglied beigetreten"));
});
client.on(Events.GuildMemberRemove, (m) => {
  if (!inGuild(m.guild.id)) return;
  void welcome.onMemberLeave(m).catch((e) => recordError("bot", e, "Abschied"));
  void invites.onMemberLeave(m).catch((e) => recordError("bot", e, "Einladung: verlassen"));
  void serverLog.onMemberLeave(m).catch((e) => recordError("bot", e, "Server-Log: verlassen"));
});
client.on(Events.InviteCreate, (i) => {
  invites.onInviteCreate(i);
  void serverLog.onInviteCreate(i).catch((e) => recordError("bot", e, "Server-Log: Einladung"));
});
client.on(Events.InviteDelete, (i) => invites.onInviteDelete(i));
client.on(Events.VoiceStateUpdate, (o, n) => {
  if (!inGuild(n.guild.id)) return;
  void tempChannels.onVoiceState(o, n).catch((e) => recordError("bot", e, "Temporäre Kanäle"));
  void waitingRoom.onVoiceState(o, n).catch((e) => recordError("bot", e, "Support-Warteraum"));
  void serverLog.onVoiceState(o, n).catch((e) => recordError("bot", e, "Server-Log: Sprachkanal"));
});
client.on(Events.ChannelDelete, (c) => void tempChannels.onChannelDelete(c.id).catch(() => undefined));
client.on(Events.MessageReactionAdd, (r, u) => void rr.onReaction(r, u, true).catch((e) => recordError("bot", e, "Reaktionsrolle vergeben")));
client.on(Events.MessageReactionRemove, (r, u) => void rr.onReaction(r, u, false).catch((e) => recordError("bot", e, "Reaktionsrolle entfernen")));
client.on(Events.Error, (e) => void recordError("bot", e, "Discord-Client"));
client.on(Events.ShardDisconnect, () => void heartbeat(false, t("Verbindung zu Discord getrennt")).catch(() => undefined));

let loops: NodeJS.Timeout[] = [];
let busy = false;

client.once(Events.ClientReady, async (c) => {
  console.log(`[bot] Angemeldet als ${c.user.tag} – ${c.guilds.cache.size} Server`);
  await heartbeat(true, null);
  await reloadModuleState().catch((e) => recordError("bot", e, "Module laden"));
  await customCmds.syncCommands().catch((e) => recordError("bot", e, "Slash-Befehle registrieren"));
  const g = c.guilds.cache.get(guildId() ?? "");
  if (g) {
    if (!(await invites.prime(g))) console.warn("[bot] Einladungen nicht lesbar – für die Einladungsnachverfolgung braucht der Bot „Server verwalten“.");
    await tempChannels.sweep().catch((e) => recordError("bot", e, "Temporäre Kanäle aufräumen"));
    await waitingRoom.resume().catch((e) => recordError("bot", e, "Warteraum fortsetzen"));
  }
  await refreshGuildCache().catch((e) => recordError("bot", e, "Server-Cache laden"));
  await guildRegistry.syncAll(c).catch((e) => recordError("bot", e, "Server-Liste abgleichen"));
  await honeypot.ensureWarning().catch((e) => recordError("bot", e, "Honeypot-Warnung"));
  onModulesReloaded(() => void honeypot.ensureWarning().catch((e) => recordError("bot", e, "Honeypot-Warnung")));
  await recordEvent({ type: "bot_started", category: "bot", module: "Discord-Bot", actor: SYSTEM_ACTOR, source: "SYSTEM", severity: "SUCCESS", summary: t("Bot gestartet als {0}", c.user.tag) });
  await botLog(t("🟢 QwickDesk gestartet ({0})", c.user.tag));
  if (guildId() && !c.guilds.cache.has(guildId()!)) console.warn(`[bot] Der Bot ist nicht auf dem konfigurierten Server ${guildId()} – Einladungslink siehe docs/DISCORD_BOT_SETUP.md`);

  loops = [
    setInterval(() => void heartbeat().catch(() => undefined), 30_000),
    setInterval(async () => {
      if (busy) return;
      busy = true;
      try { while ((await processOutbox(10)) === 10); } catch (e) { await recordError("bot", e, "Outbox-Verarbeitung"); } finally { busy = false; }
    }, 3_000),
    setInterval(() => void refreshGuildCache().catch(() => undefined), 30 * 60_000),
    // Sicherheitsnetz: Auslastung im Panel auch bei Änderungen ohne Bot-Beteiligung aktuell halten
    setInterval(() => tickets.schedulePanelRefresh(0), 10 * 60_000),
    // Supportzeiten: Panel-Status beim Öffnen/Schließen umschalten
    setInterval(() => void tickets.checkSupportTransition().catch(() => undefined), 60_000),
    // Modul-Konfiguration regelmäßig nachladen (falls ein Outbox-Auftrag verloren ging)
    setInterval(() => void reloadModuleState().catch(() => undefined), 60_000),
    setInterval(() => void polls.closeExpired().catch((e) => recordError("bot", e, "Umfragen schließen")), 30_000),
    setInterval(() => {
      void automations.tick().catch((e) => recordError("bot", e, "Geplante Nachrichten"));
      void captcha.kickUnverified().catch((e) => recordError("bot", e, "Captcha-Aufräumen"));
      void antiRaid.unlock().catch((e) => recordError("bot", e, "Lockdown beenden"));
      antiRaid.sweep();
      void stats.tick().catch((e) => recordError("bot", e, "Statistik-Kanäle"));
      void statusPanel.tick().catch((e) => recordError("bot", e, "Status-Panel"));
      void social.check().catch((e) => recordError("bot", e, "Social-Feeds"));
      void tickets.syncAllTicketChannelNames().catch((e) => recordError("bot", e, "Ticketstatus im Kanalnamen"));
    }, 60_000),
  ];
});

async function shutdown(signal: string) {
  console.log(`[bot] ${signal} – fahre herunter …`);
  loops.forEach(clearInterval);
  waitingRoom.stop();
  await heartbeat(false).catch(() => undefined);
  await recordEvent({ type: "bot_stopped", category: "bot", module: "Discord-Bot", actor: SYSTEM_ACTOR, source: "SYSTEM", severity: "WARNING", summary: t("Bot gestoppt ({0})", signal) }).catch(() => undefined);
  await client.destroy();
  await db.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("unhandledRejection", (e) => void recordError("bot", e, "Unbehandelter Fehler"));

async function main() {
  await reloadSettings();
  const token = await resolveToken();
  if (!token) {
    console.error("[bot] Kein Bot-Token gefunden. Setze DISCORD_BOT_TOKEN in der .env oder hinterlege ihn unter Discord → Einstellungen.");
    await heartbeat(false, t("Kein Bot-Token konfiguriert")).catch(() => undefined);
    process.exit(1);
  }
  try {
    await client.login(token);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[bot] Anmeldung bei Discord fehlgeschlagen:", msg);
    if (/disallowed intents/i.test(msg)) console.error("[bot] → Im Discord-Developer-Portal unter Bot die privilegierten Intents „Server Members“ und „Message Content“ aktivieren.");
    await heartbeat(false, t("Anmeldung fehlgeschlagen: {0}", msg).slice(0, 300)).catch(() => undefined);
    await recordError("bot", e, "Bot-Anmeldung fehlgeschlagen");
    process.exit(1);
  }
}
void main();
