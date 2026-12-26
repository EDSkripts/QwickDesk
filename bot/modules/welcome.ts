import { AttachmentBuilder, EmbedBuilder, type GuildMember, type PartialGuildMember } from "discord.js";
import { t } from "@/lib/i18n";
import { fillTemplate } from "@/lib/bot/modules";
import { fetchImage, renderWelcomeCard } from "@/lib/bot/welcome-card";
import { db } from "@/lib/server/db";
import { readStoredFile } from "@/lib/server/storage";
import { recordError } from "@/lib/server/events";
import { assetAttachment, hex, textChannel } from "./common";
import { cfg, enabled } from "./state";

const vars = (m: GuildMember | PartialGuildMember) => ({
  user: `<@${m.id}>`,
  username: m.user?.username ?? t("Unbekannt"),
  server: m.guild.name,
  memberCount: m.guild.memberCount,
});

/** Rollen beim Beitritt – auch vom Captcha-Modul nach erfolgreicher Verifizierung genutzt. */
export async function giveJoinRoles(m: GuildMember) {
  if (!enabled("welcome")) return;
  const c = cfg("welcome");
  const ids = (m.user.bot ? c.botRoleIds : c.autoRoleIds).filter((id) => m.guild.roles.cache.has(id));
  if (ids.length) await m.roles.add(ids, t("Rollen beim Beitritt")).catch((e) => recordError("bot", e, "Beitrittsrollen vergeben"));
}

/** Willkommenskarte für ein Mitglied rendern (null, wenn deaktiviert oder fehlgeschlagen). */
export async function welcomeCard(m: GuildMember) {
  const card = cfg("welcome").card;
  if (!card.enabled) return null;
  try {
    const name = m.displayName || m.user.username;
    const v = { ...vars(m), user: name, username: name };
    const bgAsset = card.backgroundAssetId ? await db.botAsset.findUnique({ where: { id: card.backgroundAssetId } }) : null;
    const [avatar, background] = await Promise.all([
      fetchImage(m.user.displayAvatarURL({ extension: "png", size: 256, forceStatic: true })),
      bgAsset ? readStoredFile(bgAsset.storagePath).catch(() => null) : Promise.resolve(null),
    ]);
    const png = await renderWelcomeCard({ config: card, title: fillTemplate(card.title, v), subtitle: fillTemplate(card.subtitle, v), avatar, background, fallbackName: name });
    return new AttachmentBuilder(png, { name: "willkommen.png" });
  } catch (e) {
    await recordError("bot", e, "Willkommenskarte erstellen");
    return null;
  }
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
      const card = await welcomeCard(m);
      if (c.welcome.embed) {
        const img = card ? null : await assetAttachment(c.welcome.imageAssetId, "welcome");
        const e = new EmbedBuilder()
          .setColor(hex(c.welcome.color))
          .setTitle(fillTemplate(c.welcome.title, v).slice(0, 256) || null)
          .setDescription(fillTemplate(c.welcome.message, v))
          .setFooter({ text: t("{0} · Mitglied #{1}", m.guild.name, m.guild.memberCount) })
          .setTimestamp();
        if (c.welcome.showAvatar && !card) e.setThumbnail(m.user.displayAvatarURL({ size: 256 }));
        if (card) e.setImage("attachment://willkommen.png");
        else if (img) e.setImage(`attachment://${img.file}`);
        await ch.send({ content: `<@${m.id}>`, embeds: [e], files: card ? [card] : img ? [img.attachment] : [], allowedMentions: { users: [m.id] } });
      } else {
        await ch.send({ content: fillTemplate(c.welcome.message, v), files: card ? [card] : [], allowedMentions: { users: [m.id] } });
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
