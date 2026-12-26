/**
 * Eingeschränkte Kanäle (wie bei MEE6): In eingestellten Kanälen sind nur Bilder, Videos und/oder Befehle erlaubt.
 * Alles andere wird gelöscht; der Autor bekommt auf Wunsch eine DM und/oder eine kurze Antwort im Kanal.
 */
import { PermissionFlagsBits, type Message } from "discord.js";
import { t } from "@/lib/i18n";
import { fillTemplate } from "@/lib/bot/modules";
import { allowedLabel, classifyMessage, isAllowed, parsePrefixes } from "@/lib/bot/restricted";
import { cfg, enabled } from "./state";

export async function onMessage(m: Message<true>): Promise<boolean> {
  if (!enabled("restrictedChannels")) return false;
  const c = cfg("restrictedChannels");
  const rule = c.channels.find((r) => r.channelId === m.channelId);
  if (!rule) return false;
  if (m.system) return false;

  const kind = classifyMessage({
    content: m.content,
    attachments: [...m.attachments.values()].map((a) => ({ contentType: a.contentType, name: a.name })),
    embeds: m.embeds.map((e) => ({ type: e.data.type ?? null })),
  }, parsePrefixes(c.commandPrefixes));
  if (isAllowed(rule, kind)) return false;

  const member = m.member ?? (await m.guild.members.fetch(m.author.id).catch(() => null));
  if (member && (member.id === m.guild.ownerId
    || (c.exemptStaff && member.permissions.has(PermissionFlagsBits.ManageMessages))
    || c.exemptRoleIds.some((r) => member.roles.cache.has(r)))) return false;

  const deleted = await m.delete().then(() => true, () => false);
  if (!deleted) return false;

  const text = fillTemplate(c.message, {
    user: `<@${m.author.id}>`, username: m.author.username, channel: `<#${m.channelId}>`,
    allowed: allowedLabel(rule), server: m.guild.name,
  }).slice(0, 1900);
  if (c.dmAuthor) {
    const extra = m.content.trim() ? t("\n\n**Deine Nachricht:**\n{0}", m.content.slice(0, 1500)) : "";
    await m.author.send({ content: (text + extra).slice(0, 2000), allowedMentions: { parse: [] } }).catch(() => undefined);
  }
  if (c.replyInChannel && m.channel.isSendable()) {
    const r = await m.channel.send({ content: text, allowedMentions: { users: [m.author.id] } }).catch(() => null);
    if (r) setTimeout(() => void r.delete().catch(() => undefined), c.replyDeleteAfter * 1000);
  }
  return true;
}
