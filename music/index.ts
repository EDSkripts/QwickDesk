/**
 * Separater Musik-Bot: eigenes Discord-Bot-Konto, spielt eine Playlist in einem Sprachkanal.
 * Unabhängig vom Haupt-Bot (der für den Support-Warteraum zuständig ist).
 * Konfiguration: Dashboard → Musik-Bot (BotModule "music"), Token verschlüsselt in DiscordSettings.musicBotTokenEnc.
 * Titel: BotAsset mit kind "music" (eigene Bibliothek, getrennt von der Wartemusik).
 * „Jetzt läuft“ erscheint im Chat des Sprachkanals – mit Knopf zum Überspringen.
 */
import "../bot/env";
import { spawn, type ChildProcess } from "node:child_process";
import {
  AudioPlayerStatus, NoSubscriberBehavior, StreamType, VoiceConnectionStatus,
  createAudioPlayer, createAudioResource, entersState, getVoiceConnection, joinVoiceChannel,
  type AudioPlayer,
} from "@discordjs/voice";
import ffmpegStatic from "ffmpeg-static";
import {
  ActionRowBuilder, ActivityType, ButtonBuilder, ButtonStyle, ChannelType, Client, EmbedBuilder, Events, GatewayIntentBits, MessageFlags,
  type ButtonInteraction, type GuildMember, type VoiceBasedChannel,
} from "discord.js";
import { db } from "@/lib/server/db";
import { decryptSecret } from "@/lib/server/crypto";
import { parseModuleConfig, type ModuleConfig } from "@/lib/bot/modules";
import { storedFilePath } from "@/lib/server/storage";
import { recordError, recordEvent, SYSTEM_ACTOR } from "@/lib/server/events";

const STATUS_ID = "music";
const FFMPEG = process.env.FFMPEG_PATH || (ffmpegStatic as unknown as string | null) || "ffmpeg";
const TICK_MS = 15_000;
const SKIP_KEY = "botstate:music.skip"; // vom Dashboard gesetzt: { at, by }
const NP_KEY = "botstate:music.nowPlaying"; // für das Dashboard: aktueller Titel + Nachricht im Chat
const SILVER = 0xe6e6e6;

type Cfg = ModuleConfig<"music">;

let client: Client | null = null;
let token: string | null = null;
let player: AudioPlayer | null = null;
let ffmpeg: ChildProcess | null = null;
let queue: string[] = [];
let playlistKey = "";
let current: string | null = null;
let currentId: string | null = null;
let channelRef: VoiceBasedChannel | null = null;
let npMessageId: string | null = null;
let lastSkipSeen = 0;
let skipNote: string | null = null; // wer zuletzt übersprungen hat – erscheint in der nächsten Anzeige
let state: { enabled: boolean; cfg: Cfg; guildId: string | null } = { enabled: false, cfg: parseModuleConfig("music", null), guildId: null };

async function loadState() {
  const [m, s] = await Promise.all([
    db.botModule.findUnique({ where: { key: "music" } }),
    db.discordSettings.findUnique({ where: { id: "default" }, select: { guildId: true, musicBotTokenEnc: true } }),
  ]);
  state = { enabled: m?.enabled ?? false, cfg: parseModuleConfig("music", m?.config), guildId: s?.guildId ?? process.env.DISCORD_GUILD_ID ?? null };
  let t: string | null = null;
  if (s?.musicBotTokenEnc) {
    try { t = decryptSecret(s.musicBotTokenEnc); } catch { console.error("[music] Token kann nicht entschlüsselt werden (APP_ENCRYPTION_KEY geändert?)"); }
  }
  return t ?? process.env.MUSIC_BOT_TOKEN ?? null;
}

async function status(online: boolean, error: string | null) {
  const data = {
    online, lastError: error, lastHeartbeat: new Date(),
    botTag: client?.user?.tag ?? null,
    ping: client?.ws.ping && client.ws.ping > 0 ? Math.round(client.ws.ping) : null,
    guildCount: client?.guilds.cache.size ?? null,
    version: current, // aktuell gespielter Titel (Name)
  };
  await db.botStatus.upsert({ where: { id: STATUS_ID }, create: { id: STATUS_ID, ...data, startedAt: new Date() }, update: data }).catch(() => undefined);
}

function stopAudio() {
  ffmpeg?.kill("SIGKILL");
  ffmpeg = null;
  player?.stop(true);
  current = null;
  currentId = null;
}

function leave(guildId: string | null) {
  stopAudio();
  void deleteNowPlaying();
  channelRef = null;
  void db.setting.deleteMany({ where: { key: NP_KEY } }).catch(() => undefined);
  if (guildId) getVoiceConnection(guildId)?.destroy();
  client?.user?.setActivity();
}

async function nextTrack() {
  if (!player) return;
  const c = state.cfg;
  const key = c.playlist.join(",");
  if (key !== playlistKey) { queue = []; playlistKey = key; }
  if (!queue.length) {
    queue = [...c.playlist];
    if (c.shuffle) queue.sort(() => Math.random() - 0.5);
  }
  const id = queue.shift();
  if (!id) { stopAudio(); return; }
  const asset = await db.botAsset.findUnique({ where: { id } });
  if (!asset || asset.kind !== "music") return void setTimeout(() => void nextTrack(), 1000);
  ffmpeg?.kill("SIGKILL");
  const vol = Math.max(0.01, Math.min(1, c.volume / 100)).toFixed(2);
  ffmpeg = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-i", storedFilePath(asset.storagePath), "-af", `volume=${vol}`, "-c:a", "libopus", "-b:a", "128k", "-ar", "48000", "-ac", "2", "-f", "ogg", "pipe:1"], { stdio: ["ignore", "pipe", "pipe"] });
  ffmpeg.on("error", (e) => void recordError("music", e, "ffmpeg"));
  player.play(createAudioResource(ffmpeg.stdout!, { inputType: StreamType.OggOpus }));
  current = asset.name;
  currentId = asset.id;
  void announce(asset.name).catch((e) => recordError("music", e, "Jetzt-läuft-Anzeige"));
  if (c.showNowPlaying) client?.user?.setActivity(asset.name.slice(0, 120), { type: ActivityType.Listening });
  else client?.user?.setActivity();
}

/** Titelname ohne Dateiendung */
const title = (name: string) => name.replace(/\.(mp3|ogg|wav|m4a|flac)$/i, "");

function nowPlayingRow(disabled = false) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("music:skip").setLabel("Überspringen").setEmoji("⏭️").setStyle(ButtonStyle.Secondary).setDisabled(disabled),
  );
}

async function deleteNowPlaying() {
  if (!npMessageId || !channelRef) return;
  const id = npMessageId;
  npMessageId = null;
  await channelRef.messages.delete(id).catch(() => undefined);
}

/** „Jetzt läuft“ im Chat des Sprachkanals – alte Anzeige wird ersetzt, damit der Chat sauber bleibt. */
async function announce(name: string) {
  const c = state.cfg;
  const next = queue[0] ? await db.botAsset.findUnique({ where: { id: queue[0] }, select: { name: true } }) : null;
  await db.setting.upsert({
    where: { key: NP_KEY },
    create: { key: NP_KEY, value: { title: title(name), next: next ? title(next.name) : null, since: Date.now() } },
    update: { value: { title: title(name), next: next ? title(next.name) : null, since: Date.now() } },
  }).catch(() => undefined);
  if (!c.announceInChat || !channelRef) return;
  await deleteNowPlaying();
  const embed = new EmbedBuilder().setColor(SILVER).setAuthor({ name: "Jetzt läuft" }).setTitle(`🎵 ${title(name)}`.slice(0, 256));
  if (next) embed.setDescription(`Als Nächstes: **${title(next.name)}**`.slice(0, 4000));
  if (skipNote) embed.setFooter({ text: skipNote.slice(0, 200) });
  skipNote = null;
  const msg = await channelRef.send({ embeds: [embed], components: [nowPlayingRow()], allowedMentions: { parse: [] } }).catch((e) => { void recordError("music", e, "Nachricht im Sprachkanal-Chat (Rechte prüfen)"); return null; });
  npMessageId = msg?.id ?? null;
}

/** Überspringen: Player stoppen → Idle → nächster Titel. */
function skip(note: string) {
  if (!player || !currentId) return false;
  skipNote = note;
  ffmpeg?.kill("SIGKILL");
  player.stop(true);
  return true;
}

async function onSkipButton(i: ButtonInteraction) {
  const c = state.cfg;
  const member = i.member as GuildMember | null;
  const inChannel = !!member && member.voice.channelId === c.voiceChannelId;
  if (!inChannel) return i.reply({ content: "Du musst im Musik-Kanal sein, um zu überspringen.", flags: MessageFlags.Ephemeral });
  if (c.skipRoleIds.length && !member!.roles.cache.some((r) => c.skipRoleIds.includes(r.id))) {
    return i.reply({ content: "Du darfst hier keine Titel überspringen.", flags: MessageFlags.Ephemeral });
  }
  const name = member!.displayName;
  if (!skip(`⏭️ Übersprungen von ${name}`)) return i.reply({ content: "Gerade läuft nichts.", flags: MessageFlags.Ephemeral });
  return i.deferUpdate();
}

/** Überspringen aus dem Dashboard (alle 3 s geprüft). */
async function checkDashboardSkip() {
  const row = await db.setting.findUnique({ where: { key: SKIP_KEY } }).catch(() => null);
  const v = row?.value as { at?: number; by?: string } | undefined;
  if (!v?.at || v.at <= lastSkipSeen) return;
  const fresh = lastSkipSeen !== 0 && Date.now() - v.at < 60_000;
  lastSkipSeen = v.at;
  if (fresh) skip(`⏭️ Übersprungen von ${v.by ?? "Dashboard"} (Dashboard)`);
}

async function ensurePlaying(channel: VoiceBasedChannel) {
  channelRef = channel;
  let conn = getVoiceConnection(channel.guild.id);
  if (!conn || conn.joinConfig.channelId !== channel.id) {
    conn?.destroy();
    conn = joinVoiceChannel({ channelId: channel.id, guildId: channel.guild.id, adapterCreator: channel.guild.voiceAdapterCreator, selfDeaf: true });
    conn.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([entersState(conn!, VoiceConnectionStatus.Signalling, 5_000), entersState(conn!, VoiceConnectionStatus.Connecting, 5_000)]);
      } catch { leave(channel.guild.id); }
    });
    await entersState(conn, VoiceConnectionStatus.Ready, 20_000);
  }
  if (!player) {
    player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
    player.on(AudioPlayerStatus.Idle, () => void nextTrack().catch((e) => recordError("music", e, "Nächster Titel")));
    player.on("error", (e) => { void recordError("music", e, "Wiedergabe"); void nextTrack(); });
  }
  conn.subscribe(player);
  if (player.state.status === AudioPlayerStatus.Idle) await nextTrack();
}

/** Abgleich: soll gespielt werden? Wird alle 15 s und bei Sprachkanal-Änderungen aufgerufen. */
let busy = false;
async function reconcile() {
  if (busy || !client?.isReady()) return;
  busy = true;
  try {
    const { enabled, cfg, guildId } = state;
    const guild = guildId ? client.guilds.cache.get(guildId) : undefined;
    if (!enabled || !guild || !cfg.voiceChannelId || cfg.playlist.length === 0) return leave(guildId);
    const ch = guild.channels.cache.get(cfg.voiceChannelId) ?? (await guild.channels.fetch(cfg.voiceChannelId).catch(() => null));
    if (!ch || (ch.type !== ChannelType.GuildVoice && ch.type !== ChannelType.GuildStageVoice)) return leave(guildId);
    const listeners = ch.members.filter((m) => !m.user.bot).size;
    if (cfg.onlyWithListeners && listeners === 0) return leave(guildId);
    await ensurePlaying(ch);
  } catch (e) {
    await recordError("music", e, "Musik-Bot");
  } finally {
    busy = false;
  }
}

async function start() {
  token = await loadState();
  if (!token) {
    console.log("[music] Kein Musik-Bot-Token hinterlegt – warte (Bot → Musik-Bot im Dashboard).");
    await status(false, "Kein Token hinterlegt");
    return;
  }
  client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
  client.once(Events.ClientReady, async (c) => {
    console.log(`[music] Angemeldet als ${c.user.tag} – ${c.guilds.cache.size} Server`);
    await status(true, null);
    await recordEvent({ type: "music_bot_started", category: "bot", module: "Musik-Bot", actor: SYSTEM_ACTOR, source: "SYSTEM", severity: "SUCCESS", summary: `Musik-Bot gestartet als ${c.user.tag}` }).catch(() => undefined);
    await reconcile();
  });
  client.on(Events.VoiceStateUpdate, (o, n) => {
    const ch = state.cfg.voiceChannelId;
    if (ch && (o.channelId === ch || n.channelId === ch)) void reconcile();
  });
  client.on(Events.InteractionCreate, (i) => {
    if (i.isButton() && i.customId === "music:skip") void onSkipButton(i).catch((e) => recordError("music", e, "Überspringen"));
  });
  client.on(Events.Error, (e) => void recordError("music", e, "Discord-Client"));
  await client.login(token).catch(async (e) => {
    await recordError("music", e, "Anmeldung");
    await status(false, "Anmeldung fehlgeschlagen – Token prüfen");
    client = null;
  });
}

setInterval(async () => {
  try {
    const t = await loadState();
    if (t !== token) { // Token neu, geändert oder entfernt → neu anmelden
      leave(state.guildId);
      player = null;
      await client?.destroy();
      client = null;
      await start();
      return;
    }
    if (client?.isReady()) {
      const g = state.guildId ? client.guilds.cache.get(state.guildId) : undefined;
      await status(true, g ? null : "Musik-Bot ist nicht auf dem eingestellten Server – bitte einladen");
      await reconcile();
    }
  } catch (e) {
    await recordError("music", e, "Musik-Bot Abgleich");
  }
}, TICK_MS);

// erster Lauf merkt sich den vorhandenen Wert, damit ein altes „Überspringen“ nicht nachträglich greift
void db.setting.findUnique({ where: { key: SKIP_KEY } }).then((r) => { lastSkipSeen = (r?.value as { at?: number } | undefined)?.at ?? 1; }).catch(() => { lastSkipSeen = 1; });
setInterval(() => void checkDashboardSkip().catch(() => undefined), 3_000);

process.on("unhandledRejection", (e) => void recordError("music", e, "Unbehandelter Fehler"));
for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.on(sig, async () => {
    leave(state.guildId);
    await status(false, null);
    await client?.destroy();
    process.exit(0);
  });
}

void start();
