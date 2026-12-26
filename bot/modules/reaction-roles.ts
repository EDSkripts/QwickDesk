import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, StringSelectMenuBuilder,
  type ButtonInteraction, type GuildMember, type MessageReaction, type PartialMessageReaction, type PartialUser, type StringSelectMenuInteraction, type User,
} from "discord.js";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { recordError } from "@/lib/server/events";
import { getGuild } from "../context";
import { emojiOf, hex, reactionKey, textChannel } from "./common";
import { enabled } from "./state";

type Entry = { roleId: string; label: string; emoji: string; description: string };
const entriesOf = (p: { entries: unknown }) => (p.entries as Entry[]) ?? [];

function buildMessage(p: { id: string; mode: string; title: string; description: string; color: string; exclusive: boolean; entries: unknown }) {
  const entries = entriesOf(p);
  const embed = new EmbedBuilder().setColor(hex(p.color)).setTitle(p.title).setDescription(p.description || null);
  if (p.mode === "REACTIONS") embed.addFields({ name: t("Rollen"), value: entries.map((e) => `${e.emoji} → <@&${e.roleId}>`).join("\n").slice(0, 1024) });
  const components: ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>[] = [];
  if (p.mode === "BUTTONS") {
    for (let i = 0; i < entries.length; i += 5) {
      components.push(new ActionRowBuilder<ButtonBuilder>().addComponents(entries.slice(i, i + 5).map((e) => {
        const b = new ButtonBuilder().setCustomId(`rr:btn:${p.id}:${e.roleId}`).setStyle(ButtonStyle.Secondary).setLabel(e.label.slice(0, 80));
        const em = emojiOf(e.emoji);
        if (em) b.setEmoji(em);
        return b;
      })));
    }
  }
  if (p.mode === "SELECT") {
    const menu = new StringSelectMenuBuilder().setCustomId(`rr:sel:${p.id}`).setPlaceholder(t("Rollen auswählen …"))
      .setMinValues(0).setMaxValues(p.exclusive ? 1 : entries.length)
      .addOptions(entries.map((e) => ({ label: e.label.slice(0, 100), value: e.roleId, description: e.description || undefined, emoji: emojiOf(e.emoji) })));
    components.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu));
  }
  return { embeds: [embed], components, allowedMentions: { parse: [] as [] } };
}

export async function publish(panelId: string) {
  const p = await db.reactionRolePanel.findUnique({ where: { id: panelId } });
  if (!p) return t("Panel gelöscht");
  const ch = await textChannel(p.channelId);
  if (!ch) throw new Error(t("Kanal für Reaktionsrollen nicht gefunden oder kein Textkanal"));
  const payload = buildMessage(p);
  let msg = p.messageId ? await ch.messages.fetch(p.messageId).catch(() => null) : null;
  if (msg) await msg.edit(payload);
  else msg = await ch.send(payload);
  if (p.mode === "REACTIONS") {
    await msg.reactions.removeAll().catch(() => undefined);
    for (const e of entriesOf(p)) await msg.react(e.emoji.trim()).catch((err) => recordError("bot", err, `Reaktion ${e.emoji} hinzufügen`));
  }
  await db.reactionRolePanel.update({ where: { id: p.id }, data: { messageId: msg.id } });
  return t("veröffentlicht");
}

async function apply(member: GuildMember, panel: { exclusive: boolean; entries: unknown }, wanted: string[], toggled?: string) {
  const ids = entriesOf(panel).map((e) => e.roleId).filter((id) => member.guild.roles.cache.has(id));
  const has = (id: string) => member.roles.cache.has(id);
  let add: string[] = [], remove: string[] = [];
  if (toggled) {
    if (has(toggled)) remove = [toggled];
    else { add = [toggled]; if (panel.exclusive) remove = ids.filter((id) => id !== toggled && has(id)); }
  } else {
    add = wanted.filter((id) => ids.includes(id) && !has(id));
    remove = ids.filter((id) => !wanted.includes(id) && has(id));
  }
  if (add.length) await member.roles.add(add, t("Reaktionsrollen"));
  if (remove.length) await member.roles.remove(remove, t("Reaktionsrollen"));
  return { add, remove };
}

const summary = ({ add, remove }: { add: string[]; remove: string[] }) =>
  [add.length ? t("✅ Erhalten: {0}", add.map((r) => `<@&${r}>`).join(", ")) : "", remove.length ? t("➖ Entfernt: {0}", remove.map((r) => `<@&${r}>`).join(", ")) : ""].filter(Boolean).join("\n") || t("Keine Änderung.");

export async function onButton(i: ButtonInteraction, panelId: string, roleId: string) {
  if (!enabled("reactionRoles")) return i.reply({ content: t("Reaktionsrollen sind derzeit deaktiviert."), flags: MessageFlags.Ephemeral });
  const p = await db.reactionRolePanel.findUnique({ where: { id: panelId } });
  if (!p || !i.inCachedGuild()) return i.reply({ content: t("Dieses Panel existiert nicht mehr."), flags: MessageFlags.Ephemeral });
  const r = await apply(i.member, p, [], roleId);
  return i.reply({ content: summary(r), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
}

export async function onSelect(i: StringSelectMenuInteraction, panelId: string) {
  if (!enabled("reactionRoles")) return i.reply({ content: t("Reaktionsrollen sind derzeit deaktiviert."), flags: MessageFlags.Ephemeral });
  const p = await db.reactionRolePanel.findUnique({ where: { id: panelId } });
  if (!p || !i.inCachedGuild()) return i.reply({ content: t("Dieses Panel existiert nicht mehr."), flags: MessageFlags.Ephemeral });
  const r = await apply(i.member, p, i.values);
  return i.reply({ content: summary(r), flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
}

export async function onReaction(reaction: MessageReaction | PartialMessageReaction, user: User | PartialUser, added: boolean) {
  if (user.bot || !enabled("reactionRoles")) return;
  const p = await db.reactionRolePanel.findFirst({ where: { messageId: reaction.message.id, mode: "REACTIONS" } });
  if (!p) return;
  const key = reaction.emoji.id ?? reaction.emoji.name;
  const entry = entriesOf(p).find((e) => reactionKey(e.emoji) === key);
  if (!entry) return;
  const g = await getGuild();
  const member = g ? await g.members.fetch(user.id).catch(() => null) : null;
  if (!member) return;
  if (added) {
    await member.roles.add(entry.roleId, t("Reaktionsrollen"));
    if (p.exclusive) {
      const others = entriesOf(p).filter((e) => e.roleId !== entry.roleId);
      await member.roles.remove(others.map((e) => e.roleId).filter((id) => member.roles.cache.has(id)), t("Reaktionsrollen")).catch(() => undefined);
      const msg = reaction.message.partial ? await reaction.message.fetch() : reaction.message;
      for (const o of others) await msg.reactions.cache.get(reactionKey(o.emoji))?.users.remove(user.id).catch(() => undefined);
    }
  } else {
    await member.roles.remove(entry.roleId, t("Reaktionsrollen"));
  }
}
