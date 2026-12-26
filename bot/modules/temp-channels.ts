import { ChannelType, PermissionFlagsBits, type VoiceState } from "discord.js";
import { t as tt } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { fillTemplate } from "@/lib/bot/modules";
import { recordError } from "@/lib/server/events";
import { getGuild } from "../context";
import { cfg, enabled } from "./state";

const creating = new Set<string>();

export async function onVoiceState(oldS: VoiceState, newS: VoiceState) {
  // Verlassen: leeren temporären Kanal löschen
  if (oldS.channelId && oldS.channelId !== newS.channelId) await cleanup(oldS.channelId).catch((e) => recordError("bot", e, "Temporären Kanal löschen"));
  if (!enabled("tempChannels") || !newS.channelId || oldS.channelId === newS.channelId || !newS.member) return;
  const hub = cfg("tempChannels").hubs.find((h) => h.hubChannelId === newS.channelId);
  if (!hub || creating.has(newS.member.id)) return;
  creating.add(newS.member.id);
  try {
    const m = newS.member;
    const hubCh = newS.channel!;
    const count = (await db.tempChannel.count({ where: { hubId: hub.id } })) + 1;
    const ch = await newS.guild.channels.create({
      name: fillTemplate(hub.nameTemplate, { user: m.displayName, username: m.user.username, count }).slice(0, 100),
      type: ChannelType.GuildVoice,
      parent: hub.categoryId ?? hubCh.parentId ?? undefined,
      userLimit: hub.userLimit || undefined,
      bitrate: hubCh.bitrate,
      permissionOverwrites: hub.ownerCanManage
        ? [{ id: m.id, allow: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers, PermissionFlagsBits.Connect] }]
        : [],
      reason: tt("Temporärer Kanal für {0}", m.user.username),
    });
    await db.tempChannel.create({ data: { channelId: ch.id, ownerId: m.id, hubId: hub.id } });
    await m.voice.setChannel(ch).catch(async () => {
      await ch.delete(tt("Mitglied hat den Hub verlassen")).catch(() => undefined);
      await db.tempChannel.delete({ where: { channelId: ch.id } }).catch(() => undefined);
    });
  } finally {
    creating.delete(newS.member.id);
  }
}

async function cleanup(channelId: string) {
  const t = await db.tempChannel.findUnique({ where: { channelId } });
  if (!t) return;
  const g = await getGuild();
  const ch = g?.channels.cache.get(channelId);
  if (ch && ch.isVoiceBased() && ch.members.size > 0) return;
  if (ch) await ch.delete(tt("Temporärer Kanal leer")).catch(() => undefined);
  await db.tempChannel.delete({ where: { channelId } }).catch(() => undefined);
}

/** Nach einem Neustart: leere oder verschwundene temporäre Kanäle aufräumen. */
export async function sweep() {
  const all = await db.tempChannel.findMany();
  for (const t of all) await cleanup(t.channelId).catch(() => undefined);
}

export async function onChannelDelete(channelId: string) {
  await db.tempChannel.deleteMany({ where: { channelId } });
}
