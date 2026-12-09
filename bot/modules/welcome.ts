import { EmbedBuilder, type GuildMember, type PartialGuildMember } from "discord.js";
import { fillTemplate } from "@/lib/bot/modules";
import { recordError } from "@/lib/server/events";
import { assetAttachment, hex, textChannel } from "./common";
import { cfg, enabled } from "./state";

const vars = (m: GuildMember | PartialGuildMember) => ({
  user: `<@${m.id}>`,
  username: m.user?.username ?? "Unbekannt",
  server: m.guild.name,
  memberCount: m.guild.memberCount,
});

/** Rollen beim Beitritt – auch vom Captcha-Modul nach erfolgreicher Verifizierung genutzt. */
export async function giveJoinRoles(m: GuildMember) {
  if (!enabled("welcome")) return;
  const c = cfg("welcome");
  const ids = (m.user.bot ? c.botRoleIds : c.autoRoleIds).filter((id) => m.guild.roles.cache.has(id));
  if (ids.length) await m.roles.add(ids, "Rollen beim Beitritt").catch((e) => recordError("bot", e, "Beitrittsrollen vergeben"));
}

export async function onMemberJoin(m: GuildMember, opts: { skipRoles?: boolean } = {}) {
  if (!enabled("welcome")) return;
  const c = cfg("welcome");
  if (!opts.skipRoles) await giveJoinRoles(m);
  if (m.user.bot) return;
  const v = vars(m);

  if (c.welcome.enabled) {
    const ch = await textChannel(c.welcome.channelId);
    if (ch) {
      if (c.welcome.embed) {
        const img = await assetAttachment(c.welcome.imageAssetId, "welcome");
        const e = new EmbedBuilder()
          .setColor(hex(c.welcome.color))
          .setTitle(fillTemplate(c.welcome.title, v).slice(0, 256) || null)
          .setDescription(fillTemplate(c.welcome.message, v))
          .setFooter({ text: `${m.guild.name} · Mitglied #${m.guild.memberCount}` })
          .setTimestamp();
        if (c.welcome.showAvatar) e.setThumbnail(m.user.displayAvatarURL({ size: 256 }));
        if (img) e.setImage(`attachment://${img.file}`);
        await ch.send({ content: `<@${m.id}>`, embeds: [e], files: img ? [img.attachment] : [], allowedMentions: { users: [m.id] } });
      } else {
        await ch.send({ content: fillTemplate(c.welcome.message, v), allowedMentions: { users: [m.id] } });
      }
    }
  }
  if (c.dm.enabled) await m.send(fillTemplate(c.dm.message, v)).catch(() => undefined); // DMs evtl. deaktiviert
}

export async function onMemberLeave(m: GuildMember | PartialGuildMember) {
  if (!enabled("welcome")) return;
  const g = cfg("welcome").goodbye;
  if (!g.enabled || m.user?.bot) return;
  const ch = await textChannel(g.channelId);
  if (!ch) return;
  const text = fillTemplate(g.message, vars(m));
  await ch.send(g.embed ? { embeds: [new EmbedBuilder().setColor(hex(g.color)).setDescription(text)], allowedMentions: { parse: [] } } : { content: text, allowedMentions: { parse: [] } });
}
