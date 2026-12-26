/**
 * Separater Musik-Bot: eigenes Discord-Bot-Konto, spielt eine Playlist in einem Sprachkanal.
 * Unabhängig vom Haupt-Bot (der für den Support-Warteraum zuständig ist).
 * Konfiguration: Dashboard → Musik-Bot (BotModule "music"), Token verschlüsselt in DiscordSettings.musicBotTokenEnc.
 * Titel: BotAsset mit kind "music" (eigene Bibliothek, getrennt von der Wartemusik).
 * „Jetzt läuft“ erscheint im Chat des Sprachkanals – mit Knopf zum Überspringen.
 */
import { setProcessLocale } from "@/lib/i18n/register";
import "../bot/env";
import { t as tt } from "@/lib/i18n";
import { execFile, spawn, type ChildProcess } from "node:child_process";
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
import { isYouTubeEntry } from "@/lib/youtube";
import { radioDeStationId } from "@/lib/radio";
import { recordError, recordEvent, SYSTEM_ACTOR } from "@/lib/server/events";

const STATUS_ID = "music";
const FFMPEG = process.env.FFMPEG_PATH || (ffmpegStatic as unknown as string | null) || "ffmpeg";
const TICK_MS = 15_000;
const SKIP_KEY = "botstate:music.skip"; // vom Dashboard gesetzt: { at, by }
const NP_KEY = "botstate:music.nowPlaying"; // für das Dashboard: aktueller Titel + Nachricht im Chat
const BRAND = 0x3f90ff;
const YTDLP = process.env.YTDLP_PATH || "yt-dlp";
const TITLES_KEY = "botstate:music.titles"; // YouTube-Link → Titel (fürs Dashboard)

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
let currentUrl: string | null = null;
let currentInput: string[] = []; // ffmpeg-Eingabe des laufenden Titels (für Lautstärke-Neustart)
let currentIsLive = false; // Radio: kein Spulen, Titel kommt von radio.de
let currentStationId: string | null = null; // radio.de-ID für „Jetzt läuft“
let currentLogo: string | null = null;
let liveSong: string | null = null; // gerade gespielter Song im Radio
let seekBase = 0; // Sekunden, ab denen die aktuelle ffmpeg-Instanz spielt
let appliedVolume = 0;
let playingKey = ""; // Quelle + Einträge, mit denen gerade gespielt wird
let failStreak = 0; // aufeinanderfolgende Titel, die nicht abspielbar waren
const ytTitles = new Map<string, string>();
let state: { enabled: boolean; cfg: Cfg; guildId: string | null } = { enabled: false, cfg: parseModuleConfig("music", null), guildId: null };

async function loadState() {
  const [m, s] = await Promise.all([
    db.botModule.findUnique({ where: { key: "music" } }),
    db.discordSettings.findUnique({ where: { id: "default" }, select: { guildId: true, musicBotTokenEnc: true, botLocale: true } }),
  ]);
  setProcessLocale(s?.botLocale);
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
  currentUrl = null;
  currentInput = [];
  currentIsLive = false;
  currentStationId = null;
  liveSong = null;
  playingKey = "";
}

function leave(guildId: string | null) {
  stopAudio();
  void deleteNowPlaying();
  channelRef = null;
  void db.setting.deleteMany({ where: { key: NP_KEY } }).catch(() => undefined);
  if (guildId) getVoiceConnection(guildId)?.destroy();
  client?.user?.setActivity();
}

/** Titel + direkte Audio-Adresse eines YouTube-Links über yt-dlp. */
function resolveYouTube(url: string): Promise<{ title: string; stream: string }> {
  return new Promise((resolve, reject) => {
    execFile(YTDLP, ["--no-playlist", "--no-warnings", "--js-runtimes", "node", "-f", "bestaudio/best", "--print", "title", "--print", "urls", url],
      { timeout: 45_000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        const lines = stdout.trim().split("\n").map((l) => l.trim()).filter(Boolean);
        if (err || lines.length < 2 || !/^https?:\/\//.test(lines[1])) {
          return reject(new Error(tt("YouTube-Link nicht abspielbar: {0}", (stderr || err?.message || tt("keine Audio-Adresse")).toString().split("\n").filter(Boolean).pop()?.slice(0, 300))));
        }
        resolve({ title: lines[0], stream: lines[1] });
      });
  });
}

/** radio.de: Name, Logo und Stream-Adresse eines Senders. Direkte Streams werden durchgereicht. */
async function resolveStation(entry: string): Promise<{ name: string; stream: string; logo: string | null; stationId: string | null }> {
  const id = radioDeStationId(entry);
  if (!id) return { name: new URL(entry).hostname.replace(/^www\./, ""), stream: entry, logo: null, stationId: null };
  const res = await fetch(`https://prod.radio-api.net/stations/details?stationIds=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(tt("radio.de antwortet mit {0}", res.status));
  const [st] = (await res.json()) as { name?: string; logo300x300?: string; streams?: { url?: string; status?: string }[] }[];
  const stream = st?.streams?.find((x) => x.url && x.status !== "INVALID")?.url;
  if (!stream) throw new Error(tt("Sender „{0}“ hat keinen abspielbaren Stream", id));
  return { name: st?.name ?? id, stream, logo: st?.logo300x300 ?? null, stationId: id };
}

/** Aktueller Song eines radio.de-Senders (falls bekannt) */
async function radioSong(stationId: string): Promise<string | null> {
  const res = await fetch(`https://prod.radio-api.net/stations/now-playing?stationIds=${encodeURIComponent(stationId)}`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!res?.ok) return null;
  const [np] = (await res.json().catch(() => [])) as { title?: string }[];
  return np?.title?.trim() || null;
}

async function rememberTitle(url: string, t: string) {
  if (ytTitles.get(url) === t) return;
  ytTitles.set(url, t);
  await db.setting.upsert({ where: { key: TITLES_KEY }, create: { key: TITLES_KEY, value: Object.fromEntries(ytTitles) }, update: { value: Object.fromEntries(ytTitles) } }).catch(() => undefined);
}

/** Anzeigename eines Playlist-Eintrags (Datei oder Link) */
async function entryName(entry: string) {
  if (isYouTubeEntry(entry)) return ytTitles.get(entry) ?? tt("YouTube-Titel");
  if (entry.startsWith("http")) { const id = radioDeStationId(entry); return id ? `Radio: ${id}` : `Radio: ${new URL(entry).hostname}`; }
  return (await db.botAsset.findUnique({ where: { id: entry }, select: { name: true } }))?.name ?? null;
}

/** Nicht abspielbaren Titel überspringen – laufen alle ins Leere, 60 s Pause statt Dauerschleife. */
function skipBroken() {
  failStreak++;
  const wait = failStreak >= Math.max(1, entries().length) ? 60_000 : 1_000;
  if (wait > 1_000) failStreak = 0;
  setTimeout(() => void nextTrack(), wait);
}

/** Einträge der aktiven Quelle (Playlist oder Radio-Sender) */
const entries = () => (state.cfg.source === "radio" ? state.cfg.stations : state.cfg.playlist);
const entriesKey = () => `${state.cfg.source}|${entries().join(",")}`;

/** ffmpeg mit Lautstärke starten und dem Player übergeben (seek in Sekunden, nur bei Dateien/YouTube). */
function playInput(input: string[], seek = 0) {
  if (!player) return;
  const old = ffmpeg;
  const vol = Math.max(0.01, Math.min(1, state.cfg.volume / 100)).toFixed(2);
  const pre = seek > 0 ? ["-ss", seek.toFixed(1)] : [];
  ffmpeg = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", ...pre, ...input, "-vn", "-af", `volume=${vol}`, "-c:a", "libopus", "-b:a", "128k", "-ar", "48000", "-ac", "2", "-f", "ogg", "pipe:1"], { stdio: ["ignore", "pipe", "pipe"] });
  ffmpeg.on("error", (e) => void recordError("music", e, "ffmpeg"));
  player.play(createAudioResource(ffmpeg.stdout!, { inputType: StreamType.OggOpus }));
  old?.kill("SIGKILL");
  seekBase = seek;
  appliedVolume = state.cfg.volume;
}

/** Lautstärke übernehmen: laufenden Titel an derselben Stelle mit neuer Lautstärke weiterspielen. */
function applyVolume() {
  if (!player || !currentId || !currentInput.length || appliedVolume === state.cfg.volume) return;
  const st = player.state;
  const pos = currentIsLive ? 0 : seekBase + ("resource" in st ? st.resource.playbackDuration / 1000 : 0);
  playInput(currentInput, pos);
}

async function nextTrack() {
  if (!player) return;
  const c = state.cfg;
  const key = entriesKey();
  if (key !== playlistKey) { queue = []; playlistKey = key; }
  if (!queue.length) {
    queue = [...entries()];
    if (c.shuffle && c.source === "playlist") queue.sort(() => Math.random() - 0.5);
  }
  playingKey = key;
  const id = queue.shift();
  if (!id) { stopAudio(); return; }
  let input: string[];
  let name: string;
  let link: string | null = null;
  let live = false;
  let stationId: string | null = null;
  let logo: string | null = null;
  if (c.source === "radio") {
    try {
      const st = await resolveStation(id);
      input = ["-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "5", "-i", st.stream];
      name = st.name;
      link = id;
      live = true;
      stationId = st.stationId;
      logo = st.logo;
    } catch (e) {
      void recordError("music", e, `Radio: ${id}`);
      return skipBroken();
    }
    if (!player) return;
  } else if (isYouTubeEntry(id)) {
    try {
      const yt = await resolveYouTube(id);
      await rememberTitle(id, yt.title);
      input = ["-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "5", "-i", yt.stream];
      name = yt.title;
      link = id;
    } catch (e) {
      void recordError("music", e, `YouTube: ${id}`);
      return skipBroken();
    }
    if (!player) return; // währenddessen gestoppt
  } else {
    const asset = await db.botAsset.findUnique({ where: { id } });
    if (!asset || asset.kind !== "music") return skipBroken();
    input = ["-i", storedFilePath(asset.storagePath)];
    name = asset.name;
  }
  failStreak = 0;
  currentInput = input;
  currentIsLive = live;
  currentStationId = stationId;
  currentLogo = logo;
  liveSong = stationId ? await radioSong(stationId) : null;
  playInput(input);
  current = name;
  currentId = id;
  currentUrl = link;
  void announce(name).catch((e) => recordError("music", e, "Jetzt-läuft-Anzeige"));
  setActivity();
}

function setActivity() {
  if (!state.cfg.showNowPlaying || !current) return void client?.user?.setActivity();
  const text = liveSong ? `${liveSong} · ${current}` : title(current);
  client?.user?.setActivity(text.slice(0, 120), { type: ActivityType.Listening });
}

/** Titelname ohne Dateiendung */
const title = (name: string) => name.replace(/\.(mp3|ogg|wav|m4a|flac)$/i, "");

function nowPlayingRow() {
  const c = state.cfg;
  const row = new ActionRowBuilder<ButtonBuilder>();
  if (c.volumeInChat) row.addComponents(new ButtonBuilder().setCustomId("music:voldown").setEmoji("🔉").setLabel(tt("Leiser")).setStyle(ButtonStyle.Secondary).setDisabled(c.volume <= 5));
  const radioOne = c.source === "radio" && c.stations.length <= 1;
  if (!radioOne) row.addComponents(new ButtonBuilder().setCustomId("music:skip").setLabel(c.source === "radio" ? tt("Nächster Sender") : tt("Überspringen")).setEmoji("⏭️").setStyle(ButtonStyle.Secondary));
  if (c.volumeInChat) row.addComponents(new ButtonBuilder().setCustomId("music:volup").setEmoji("🔊").setLabel(tt("Lauter")).setStyle(ButtonStyle.Secondary).setDisabled(c.volume >= 100));
  return row.components.length ? [row] : [];
}

function nowPlayingEmbed(name: string, next: string | null) {
  const c = state.cfg;
  const embed = new EmbedBuilder().setColor(BRAND);
  if (currentIsLive) {
    embed.setAuthor({ name: "📻 Radio" }).setTitle(name.slice(0, 256));
    if (currentLogo) embed.setThumbnail(currentLogo);
    embed.setDescription(liveSong ? `🎵 **${liveSong}**`.slice(0, 4000) : tt("Live-Stream"));
  } else {
    embed.setAuthor({ name: tt("Jetzt läuft") }).setTitle(`🎵 ${title(name)}`.slice(0, 256));
    if (next) embed.setDescription(tt("Als Nächstes: **{0}**", title(next)).slice(0, 4000));
  }
  if (currentUrl && !currentUrl.includes("stream")) embed.setURL(currentUrl);
  const foot = [tt("🔊 Lautstärke {0} %", c.volume), skipNote].filter(Boolean).join(" · ");
  embed.setFooter({ text: foot.slice(0, 200) });
  return embed;
}

/** Laufende Anzeige im Chat aktualisieren (Lautstärke, neuer Radio-Song) – ohne neue Nachricht. */
async function refreshNowPlaying() {
  if (!npMessageId || !channelRef || !current) return;
  const nextName = queue[0] && !currentIsLive ? await entryName(queue[0]) : null;
  await channelRef.messages.edit(npMessageId, { embeds: [nowPlayingEmbed(current, nextName)], components: nowPlayingRow() }).catch(() => undefined);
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
  const nextName = queue[0] && !currentIsLive ? await entryName(queue[0]) : null;
  const next = nextName ? { name: nextName } : null;
  const shown = liveSong ? `${liveSong} · ${title(name)}` : title(name);
  await db.setting.upsert({
    where: { key: NP_KEY },
    create: { key: NP_KEY, value: { title: shown, next: next ? title(next.name) : null, since: Date.now() } },
    update: { value: { title: shown, next: next ? title(next.name) : null, since: Date.now() } },
  }).catch(() => undefined);
  if (!c.announceInChat || !channelRef) return;
  await deleteNowPlaying();
  const embed = nowPlayingEmbed(name, next?.name ?? null);
  skipNote = null;
  const msg = await channelRef.send({ embeds: [embed], components: nowPlayingRow(), allowedMentions: { parse: [] } }).catch((e) => { void recordError("music", e, "Nachricht im Sprachkanal-Chat (Rechte prüfen)"); return null; });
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

/** Darf dieses Mitglied den Musik-Bot steuern? (im Kanal + ggf. Rolle) – antwortet selbst, wenn nicht. */
async function mayControl(i: ButtonInteraction): Promise<GuildMember | null> {
  const c = state.cfg;
  const member = i.member as GuildMember | null;
  if (!member || member.voice.channelId !== c.voiceChannelId) {
    await i.reply({ content: tt("Du musst im Musik-Kanal sein, um den Musik-Bot zu steuern."), flags: MessageFlags.Ephemeral });
    return null;
  }
  if (c.skipRoleIds.length && !member.roles.cache.some((r) => c.skipRoleIds.includes(r.id))) {
    await i.reply({ content: tt("Du darfst den Musik-Bot hier nicht steuern."), flags: MessageFlags.Ephemeral });
    return null;
  }
  return member;
}

async function onSkipButton(i: ButtonInteraction) {
  const member = await mayControl(i);
  if (!member) return;
  const what = state.cfg.source === "radio" ? tt("Sender gewechselt") : tt("Übersprungen");
  if (!skip(tt("⏭️ {0} von {1}", what, member.displayName))) return i.reply({ content: tt("Gerade läuft nichts."), flags: MessageFlags.Ephemeral });
  return i.deferUpdate();
}

/** Lauter/Leiser in 10er-Schritten – wird dauerhaft gespeichert (auch im Dashboard sichtbar). */
async function onVolumeButton(i: ButtonInteraction, delta: number) {
  const member = await mayControl(i);
  if (!member) return;
  const v = Math.max(5, Math.min(100, Math.round((state.cfg.volume + delta) / 5) * 5));
  if (v === state.cfg.volume) return i.deferUpdate();
  state.cfg = { ...state.cfg, volume: v };
  const row = await db.botModule.findUnique({ where: { key: "music" } });
  const cfg = { ...((row?.config ?? {}) as Record<string, unknown>), volume: v };
  await db.botModule.update({ where: { key: "music" }, data: { config: cfg } }).catch((e) => recordError("music", e, "Lautstärke speichern"));
  await i.deferUpdate();
  skipNote = `${delta > 0 ? "🔊" : "🔉"} ${member.displayName}`;
  applyVolume();
  await refreshNowPlaying();
}

/** Überspringen aus dem Dashboard (alle 3 s geprüft). */
async function checkDashboardSkip() {
  const row = await db.setting.findUnique({ where: { key: SKIP_KEY } }).catch(() => null);
  const v = row?.value as { at?: number; by?: string } | undefined;
  if (!v?.at || v.at <= lastSkipSeen) return;
  const fresh = lastSkipSeen !== 0 && Date.now() - v.at < 60_000;
  lastSkipSeen = v.at;
  if (fresh) skip(tt("⏭️ Übersprungen von {0} (Dashboard)", v.by ?? "Dashboard"));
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
    if (!enabled || !guild || !cfg.voiceChannelId || entries().length === 0) return leave(guildId);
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

let lastLoginAttempt = 0;
let loginFailures = 0;

async function start() {
  lastLoginAttempt = Date.now();
  token = await loadState();
  if (!token) {
    console.log("[music] Kein Musik-Bot-Token hinterlegt – warte (Bot → Musik-Bot im Dashboard).");
    await status(false, tt("Kein Token hinterlegt"));
    return;
  }
  client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
  client.once(Events.ClientReady, async (c) => {
    console.log(`[music] Angemeldet als ${c.user.tag} – ${c.guilds.cache.size} Server`);
    await status(true, null);
    await recordEvent({ type: "music_bot_started", category: "bot", module: "Musik-Bot", actor: SYSTEM_ACTOR, source: "SYSTEM", severity: "SUCCESS", summary: tt("Musik-Bot gestartet als {0}", c.user.tag) }).catch(() => undefined);
    await reconcile();
  });
  client.on(Events.VoiceStateUpdate, (o, n) => {
    const ch = state.cfg.voiceChannelId;
    if (ch && (o.channelId === ch || n.channelId === ch)) void reconcile();
  });
  client.on(Events.InteractionCreate, (i) => {
    if (!i.isButton()) return;
    if (i.customId === "music:skip") void onSkipButton(i).catch((e) => recordError("music", e, "Überspringen"));
    else if (i.customId === "music:volup") void onVolumeButton(i, 10).catch((e) => recordError("music", e, "Lautstärke"));
    else if (i.customId === "music:voldown") void onVolumeButton(i, -10).catch((e) => recordError("music", e, "Lautstärke"));
  });
  client.on(Events.Error, (e) => void recordError("music", e, "Discord-Client"));
  await client.login(token).then(() => { loginFailures = 0; }).catch(async (e) => {
    loginFailures++;
    const invalid = (e as { code?: string })?.code === "TokenInvalid";
    await recordError("music", e, "Anmeldung");
    await status(false, invalid ? tt("Anmeldung fehlgeschlagen – Token prüfen") : tt("Keine Verbindung zu Discord – neuer Versuch läuft automatisch"));
    await client?.destroy().catch(() => undefined);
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
    // Anmeldung fehlgeschlagen (z. B. Netz-Aussetzer beim Start) → automatisch erneut versuchen,
    // erst nach 30 s, dann immer länger bis höchstens 10 Minuten
    if (token && !client) {
      const wait = Math.min(10 * 60_000, 30_000 * 2 ** Math.max(0, loginFailures - 1));
      if (Date.now() - lastLoginAttempt >= wait) await start();
      return;
    }
    if (client?.isReady()) {
      const g = state.guildId ? client.guilds.cache.get(state.guildId) : undefined;
      await status(true, g ? null : tt("Musik-Bot ist nicht auf dem eingestellten Server – bitte einladen"));
      await reconcile();
      if (currentId && playingKey && playingKey !== entriesKey()) skip(tt("🔁 Neue Auswahl aus dem Dashboard")); // Quelle/Sender geändert
      else if (currentId && appliedVolume !== state.cfg.volume) { applyVolume(); await refreshNowPlaying(); }
    }
  } catch (e) {
    await recordError("music", e, "Musik-Bot Abgleich");
  }
}, TICK_MS);

// Radio: aktuellen Song alle 30 s nachladen und die Anzeige auffrischen
setInterval(async () => {
  if (!currentStationId || !currentIsLive) return;
  const song = await radioSong(currentStationId);
  if (song && song !== liveSong) {
    liveSong = song;
    setActivity();
    await refreshNowPlaying();
    await db.setting.update({ where: { key: NP_KEY }, data: { value: { title: `${song} · ${current}`, next: null, since: Date.now() } } }).catch(() => undefined);
  }
}, 30_000);

// yt-dlp aktuell halten (YouTube ändert sich oft) – beim Start und einmal täglich
const updateYtDlp = () => execFile(YTDLP, ["-U"], { timeout: 120_000 }, (err, out) => {
  if (err) console.warn("[music] yt-dlp-Update nicht möglich:", err.message.split("\n")[0]);
  else console.log("[music]", out.trim().split("\n").pop());
});
updateYtDlp();
setInterval(updateYtDlp, 24 * 3_600_000);
void db.setting.findUnique({ where: { key: TITLES_KEY } }).then((r) => {
  for (const [k, v] of Object.entries((r?.value ?? {}) as Record<string, string>)) if (typeof v === "string") ytTitles.set(k, v);
}).catch(() => undefined);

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
