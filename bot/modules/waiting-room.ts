import { spawn, type ChildProcess } from "node:child_process";
import { t } from "@/lib/i18n";
import {
  AudioPlayerStatus, NoSubscriberBehavior, StreamType, VoiceConnectionStatus,
  createAudioPlayer, createAudioResource, entersState, getVoiceConnection, joinVoiceChannel,
  type AudioPlayer, type VoiceConnection,
} from "@discordjs/voice";
import ffmpegStatic from "ffmpeg-static";
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, MessageFlags,
  type ButtonInteraction, type GuildMember, type VoiceBasedChannel, type VoiceState,
} from "discord.js";
import { db } from "@/lib/server/db";
import { fillTemplate } from "@/lib/bot/modules";
import { activePlaylist, waitingRoomHours, waitingRoomStatus } from "@/lib/bot/waiting-hours";
import { storedFilePath } from "@/lib/server/storage";
import { recordError, recordEvent, SYSTEM_ACTOR } from "@/lib/server/events";
import { COLORS, getGuild } from "../context";
import { isTicketStaff } from "../perms";
import { textChannel } from "./common";
import { cfg, enabled } from "./state";

/**
 * Support-Warteraum: Wartemusik (ffmpeg → Ogg/Opus, keine Opus-Bibliothek nötig), Team-Benachrichtigung und „Übernehmen“.
 * Benötigt: Intent GuildVoiceStates, Rechte Connect/Speak/Move Members im Warteraum und in den Support-Räumen.
 */
const FFMPEG = process.env.FFMPEG_PATH || (ffmpegStatic as unknown as string | null) || "ffmpeg";

let player: AudioPlayer | null = null;
let ffmpeg: ChildProcess | null = null;
let queue: string[] = [];
let leaveTimer: NodeJS.Timeout | null = null;
/** Status, zu dem die aktuelle Warteschlange gehört (true = geöffnet) */
let playingOpen: boolean | null = null;
let hoursTimer: NodeJS.Timeout | null = null;

/** Öffnungsstatus des Warteraums – frisch gelesen, damit Änderungen im Dashboard sofort gelten. */
export async function currentStatus(now = new Date()) {
  const c = cfg("waitingRoom");
  const ticket = c.hoursMode === "tickets"
    ? await db.discordSettings.findUnique({ where: { id: "default" }, select: { supportHoursEnabled: true, supportHours: true } })
    : null;
  return waitingRoomStatus(waitingRoomHours(c.hoursMode, c.hours, ticket), now);
}

/** Jede Minute prüfen, ob die Öffnungszeit gewechselt hat – dann sofort die andere Musik spielen. */
function watchHours() {
  if (hoursTimer) return;
  hoursTimer = setInterval(() => {
    if (!player) return;
    void currentStatus().then((st) => {
      if (playingOpen !== null && st.open !== playingOpen) { queue = []; void nextTrack(); }
    }).catch((e) => recordError("bot", e, "Warteraum-Öffnungszeiten"));
  }, 60_000);
}

const humansIn = (ch: VoiceBasedChannel | null | undefined) => (ch ? ch.members.filter((m) => !m.user.bot).size : 0);

async function nextTrack() {
  const c = cfg("waitingRoom");
  if (!player) return;
  const { open } = await currentStatus();
  if (playingOpen !== open) queue = [];
  playingOpen = open;
  if (!queue.length) {
    queue = [...activePlaylist(open, c.playlist, c.closedPlaylist)];
    if (c.shuffle) queue.sort(() => Math.random() - 0.5);
  }
  const id = queue.shift();
  if (!id) { ffmpeg?.kill("SIGKILL"); ffmpeg = null; player.stop(true); return; } // keine Musik für diesen Status
  const asset = await db.botAsset.findUnique({ where: { id } });
  if (!asset || asset.kind !== "audio") return void setTimeout(() => void nextTrack(), 1000);
  ffmpeg?.kill("SIGKILL");
  const vol = Math.max(0.01, Math.min(1, c.volume / 100)).toFixed(2);
  ffmpeg = spawn(FFMPEG, ["-hide_banner", "-loglevel", "error", "-i", storedFilePath(asset.storagePath), "-af", `volume=${vol}`, "-c:a", "libopus", "-b:a", "96k", "-ar", "48000", "-ac", "2", "-f", "ogg", "pipe:1"], { stdio: ["ignore", "pipe", "pipe"] });
  ffmpeg.on("error", (e) => void recordError("bot", e, "ffmpeg für Wartemusik"));
  player.play(createAudioResource(ffmpeg.stdout!, { inputType: StreamType.OggOpus }));
}

async function ensurePlaying(channel: VoiceBasedChannel) {
  if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; }
  let conn: VoiceConnection | undefined = getVoiceConnection(channel.guild.id);
  if (!conn || conn.joinConfig.channelId !== channel.id) {
    conn = joinVoiceChannel({ channelId: channel.id, guildId: channel.guild.id, adapterCreator: channel.guild.voiceAdapterCreator, selfDeaf: true });
    conn.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([entersState(conn!, VoiceConnectionStatus.Signalling, 5_000), entersState(conn!, VoiceConnectionStatus.Connecting, 5_000)]);
      } catch { stop(); }
    });
    await entersState(conn, VoiceConnectionStatus.Ready, 20_000);
  }
  if (!player) {
    player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } });
    player.on(AudioPlayerStatus.Idle, () => void nextTrack().catch((e) => recordError("bot", e, "Nächster Titel")));
    player.on("error", (e) => { void recordError("bot", e, "Wartemusik"); void nextTrack(); });
    conn.subscribe(player);
    queue = [];
    playingOpen = null;
    watchHours();
    await nextTrack();
  } else {
    conn.subscribe(player);
    if (player.state.status === AudioPlayerStatus.Idle) await nextTrack();
  }
}

export function stop() {
  ffmpeg?.kill("SIGKILL");
  ffmpeg = null;
  player?.stop(true);
  player = null;
  queue = [];
  playingOpen = null;
  if (hoursTimer) { clearInterval(hoursTimer); hoursTimer = null; }
  void getGuild().then((g) => g && getVoiceConnection(g.id)?.destroy()).catch(() => undefined);
}

function notifyRow(sessionId: string, disabled = false) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`wait:take:${sessionId}`).setStyle(ButtonStyle.Success).setEmoji("🎧").setLabel(t("Übernehmen")).setDisabled(disabled),
  );
}

async function updateNotify(session: { id: string; notifyMessageId: string | null }, embed: EmbedBuilder) {
  const ch = await textChannel(cfg("waitingRoom").notifyChannelId);
  if (!ch || !session.notifyMessageId) return;
  const msg = await ch.messages.fetch(session.notifyMessageId).catch(() => null);
  await msg?.edit({ content: null, embeds: [embed], components: [notifyRow(session.id, true)] }).catch(() => undefined);
}

async function onJoin(member: GuildMember, channel: VoiceBasedChannel) {
  const c = cfg("waitingRoom");
  const open = await db.supportWaitSession.findFirst({ where: { userId: member.id, handledAt: null, leftAt: null } });
  if (open) return;
  const session = await db.supportWaitSession.create({ data: { userId: member.id, userTag: member.user.username } });
  const waiting = humansIn(channel);
  const st = await currentStatus();
  const ch = st.open || c.closedNotify ? await textChannel(c.notifyChannelId) : null;
  if (ch) {
    const msg = await ch.send({
      content: c.notifyRoleId ? `<@&${c.notifyRoleId}>` : undefined,
      embeds: [new EmbedBuilder().setColor(COLORS.brand).setDescription(fillTemplate(c.message, { user: `<@${member.id}>`, username: member.user.username, waiting })).setFooter({ text: st.open ? t("{0} im Warteraum", waiting) : t("{0} im Warteraum · außerhalb der Öffnungszeiten", waiting) }).setTimestamp()],
      components: [notifyRow(session.id)],
      allowedMentions: { roles: c.notifyRoleId ? [c.notifyRoleId] : [] },
    });
    await db.supportWaitSession.update({ where: { id: session.id }, data: { notifyMessageId: msg.id } });
  }
  if (c.dmUser) {
    const text = st.open ? c.dmMessage : c.closedDmMessage;
    await member.send(fillTemplate(text, { username: member.user.username, next: st.next ?? "bald" })).catch(() => undefined);
  }
  await ensurePlaying(channel).catch((e) => recordError("bot", e, "Warteraum betreten"));
}

async function onLeave(member: GuildMember, channel: VoiceBasedChannel | null) {
  const s = await db.supportWaitSession.findFirst({ where: { userId: member.id, handledAt: null, leftAt: null }, orderBy: { joinedAt: "desc" } });
  if (s) {
    await db.supportWaitSession.update({ where: { id: s.id }, data: { leftAt: new Date() } });
    await updateNotify(s, new EmbedBuilder().setColor(0x64748b).setDescription(t("👋 <@{0}> hat den Warteraum verlassen (nach {1} Min.).", member.id, Math.max(1, Math.round((Date.now() - s.joinedAt.getTime()) / 60_000)))));
  }
  if (humansIn(channel) === 0) {
    if (leaveTimer) clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => { leaveTimer = null; stop(); }, 30_000);
  }
}

export async function onVoiceState(oldS: VoiceState, newS: VoiceState) {
  if (!enabled("waitingRoom")) return;
  const roomId = cfg("waitingRoom").voiceChannelId;
  if (!roomId || !newS.member || newS.member.user.bot) return;
  if (newS.channelId === roomId && oldS.channelId !== roomId) await onJoin(newS.member, newS.channel!);
  else if (oldS.channelId === roomId && newS.channelId !== roomId) await onLeave(newS.member, oldS.channel);
}

export async function take(i: ButtonInteraction, sessionId: string) {
  if (!i.inCachedGuild()) return;
  if (!(await isTicketStaff(i.member))) return i.reply({ content: t("Nur das Support-Team kann übernehmen."), flags: MessageFlags.Ephemeral });
  const s = await db.supportWaitSession.findUnique({ where: { id: sessionId } });
  if (!s || s.handledAt || s.leftAt) return i.reply({ content: t("Diese Anfrage ist bereits erledigt."), flags: MessageFlags.Ephemeral });
  const c = cfg("waitingRoom");
  const target = await i.guild.members.fetch(s.userId).catch(() => null);
  if (!target?.voice.channelId || target.voice.channelId !== c.voiceChannelId) return i.reply({ content: t("Das Mitglied ist nicht mehr im Warteraum."), flags: MessageFlags.Ephemeral });

  const mine = i.member.voice.channel;
  const room = mine && mine.id !== c.voiceChannelId
    ? mine
    : c.supportRoomIds.map((id) => i.guild.channels.cache.get(id)).find((ch): ch is VoiceBasedChannel => !!ch && (ch.type === ChannelType.GuildVoice || ch.type === ChannelType.GuildStageVoice) && humansIn(ch) === 0);
  if (!room) return i.reply({ content: t("Kein freier Support-Raum gefunden. Betritt zuerst einen Sprachkanal, dann verschiebe ich das Mitglied zu dir."), flags: MessageFlags.Ephemeral });

  await target.voice.setChannel(room, t("Support übernommen von {0}", i.user.username));
  if (i.member.voice.channelId && i.member.voice.channelId !== room.id) await i.member.voice.setChannel(room).catch(() => undefined);
  const waitMin = Math.max(0, Math.round((Date.now() - s.joinedAt.getTime()) / 60_000));
  await db.supportWaitSession.update({ where: { id: s.id }, data: { handledAt: new Date(), handledById: i.user.id, handledByTag: i.user.username } });
  await i.update({ content: null, embeds: [new EmbedBuilder().setColor(0x2fc77a).setDescription(t("✅ <@{0}> wurde von <@{1}> übernommen → <#{2}> (Wartezeit {3} Min.)", s.userId, i.user.id, room.id, waitMin)).setTimestamp()], components: [notifyRow(s.id, true)], allowedMentions: { parse: [] } });
  await recordEvent({ type: "waiting_room_taken", category: "tickets", module: "Support-Warteraum", actor: SYSTEM_ACTOR, source: "DISCORD", report: false, summary: t("{0} hat {1} übernommen ({2} Min. gewartet)", i.user.username, s.userTag, waitMin) });
}

/** Nach Neustart: offene Sitzungen ohne Mitglied im Warteraum schließen, Musik fortsetzen. */
export async function resume() {
  if (!enabled("waitingRoom")) return;
  const g = await getGuild();
  const roomId = cfg("waitingRoom").voiceChannelId;
  const room = roomId ? g?.channels.cache.get(roomId) : null;
  const present = room && room.isVoiceBased() ? new Set(room.members.filter((m) => !m.user.bot).map((m) => m.id)) : new Set<string>();
  await db.supportWaitSession.updateMany({ where: { handledAt: null, leftAt: null, userId: { notIn: [...present] } }, data: { leftAt: new Date() } });
  if (room && room.isVoiceBased() && present.size) await ensurePlaying(room).catch((e) => recordError("bot", e, "Wartemusik fortsetzen"));
}
