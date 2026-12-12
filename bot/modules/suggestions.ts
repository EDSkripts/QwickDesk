/**
 * Vorschläge: /vorschlag (Formular) oder einfach in den Vorschlagskanal schreiben.
 * Die Community stimmt per Button ab, das Team entscheidet in Discord oder im Dashboard.
 */
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, ModalBuilder, SlashCommandBuilder, StringSelectMenuBuilder,
  TextInputBuilder, TextInputStyle, ThreadAutoArchiveDuration,
  type ButtonInteraction, type ChatInputCommandInteraction, type GuildMember, type Message, type ModalSubmitInteraction, type StringSelectMenuInteraction,
} from "discord.js";
import type { SuggestionStatus } from "@/generated/prisma/client";
import { db } from "@/lib/server/db";
import { recordError, recordEvent } from "@/lib/server/events";
import { SUGGESTION_CLOSED, SUGGESTION_STATUS, SUGGESTION_STATUS_KEYS, approval, splitMessage, suggestionNo } from "@/lib/suggestions";
import { ctx } from "../context";
import { hasPerm, isGuildAdmin, linkedUser, memberHasRole } from "../perms";
import { textChannel } from "./common";
import { cfg, enabled } from "./state";

export const SUGGEST_COMMAND = new SlashCommandBuilder().setName("vorschlag").setDescription("Einen Vorschlag für den Server einreichen").setDMPermission(false);
export const suggestCommandEnabled = () => enabled("suggestions") && !!cfg("suggestions").channelId;

const bar = (pct: number) => "█".repeat(Math.round(pct / 10)) + "░".repeat(10 - Math.round(pct / 10));

async function payload(id: string) {
  const s = await db.suggestion.findUnique({ where: { id }, include: { votes: { select: { value: true } } } });
  if (!s) return null;
  const up = s.votes.filter((v) => v.value > 0).length;
  const down = s.votes.filter((v) => v.value < 0).length;
  const pct = approval(up, down);
  const st = SUGGESTION_STATUS[s.status];
  const closed = SUGGESTION_CLOSED.includes(s.status);
  const embed = new EmbedBuilder()
    .setColor(st.color)
    .setAuthor({ name: `💡 Vorschlag ${suggestionNo(s.number)} · von ${s.authorTag}` })
    .setTitle(s.title.slice(0, 256))
    .setDescription(s.content.slice(0, 3500))
    .addFields(
      { name: "Status", value: `${st.emoji} **${st.label}** – ${st.text}`, inline: false },
      { name: "Abstimmung", value: pct === null ? "Noch keine Stimmen – sei die erste Person!" : `\`${bar(pct)}\` **${pct} %** Zustimmung · 👍 ${up} · 👎 ${down}`, inline: false },
    )
    .setFooter({ text: closed ? "Abstimmung beendet" : "Stimme mit den Buttons ab · erneut klicken zieht die Stimme zurück" })
    .setTimestamp(s.createdAt);
  if (s.staffNote) embed.addFields({ name: `Antwort des Teams${s.decidedByTag ? ` (${s.decidedByTag})` : ""}`, value: s.staffNote.slice(0, 1000) });
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`sugg:vote:${s.id}:up`).setStyle(ButtonStyle.Success).setEmoji("👍").setLabel(String(up)).setDisabled(closed),
    new ButtonBuilder().setCustomId(`sugg:vote:${s.id}:down`).setStyle(ButtonStyle.Danger).setEmoji("👎").setLabel(String(down)).setDisabled(closed),
    new ButtonBuilder().setCustomId(`sugg:manage:${s.id}`).setStyle(ButtonStyle.Secondary).setEmoji("⚙️").setLabel("Team"),
  );
  return { s, data: { embeds: [embed], components: [row], allowedMentions: { parse: [] as [] } } };
}

/** Vorschlag posten oder vorhandene Nachricht aktualisieren. */
export async function publish(id: string) {
  const r = await payload(id);
  if (!r) return "gelöscht";
  const channelId = r.s.channelId ?? cfg("suggestions").channelId;
  const ch = await textChannel(channelId);
  if (!ch) throw new Error("Vorschlagskanal nicht gefunden");
  const existing = r.s.messageId ? await ch.messages.fetch(r.s.messageId).catch(() => null) : null;
  if (existing) { await existing.edit(r.data); return "aktualisiert"; }
  const msg = await ch.send(r.data);
  let threadId: string | null = null;
  if (cfg("suggestions").createThread && "threads" in ch) {
    const thread = await msg.startThread({ name: `💬 ${suggestionNo(r.s.number)} ${r.s.title}`.slice(0, 100), autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek }).catch(() => null);
    threadId = thread?.id ?? null;
  }
  await db.suggestion.update({ where: { id }, data: { channelId: ch.id, messageId: msg.id, threadId } });
  return "gepostet";
}

const pendingRender = new Map<string, NodeJS.Timeout>();
function scheduleRender(id: string, delay = 1500) {
  if (pendingRender.has(id)) return;
  pendingRender.set(id, setTimeout(() => {
    pendingRender.delete(id);
    void publish(id).catch((e) => recordError("bot", e, "Vorschlag aktualisieren"));
  }, delay));
}

async function create(input: { title: string; content: string; authorId: string; authorTag: string }): Promise<{ ok: true; number: number } | { ok: false; error: string }> {
  const c = cfg("suggestions");
  if (!c.channelId) return { ok: false, error: "Es ist noch kein Vorschlagskanal eingerichtet." };
  if (input.content.length < c.minLength) return { ok: false, error: `Bitte beschreibe deinen Vorschlag etwas genauer (mindestens ${c.minLength} Zeichen).` };
  if (c.cooldownMin > 0) {
    const last = await db.suggestion.findFirst({ where: { authorId: input.authorId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    const wait = last ? last.createdAt.getTime() + c.cooldownMin * 60_000 - Date.now() : 0;
    if (wait > 0) return { ok: false, error: `Du kannst in ${Math.ceil(wait / 60_000)} Minute(n) wieder einen Vorschlag einreichen.` };
  }
  const s = await db.suggestion.create({ data: { ...input, title: input.title.slice(0, 120), content: input.content.slice(0, 3500), channelId: c.channelId } });
  await publish(s.id);
  await recordEvent({ type: "suggestion_created", category: "communication", module: "Vorschläge", actor: { id: null, label: input.authorTag }, source: "DISCORD", report: false, summary: `Neuer Vorschlag ${suggestionNo(s.number)}: ${s.title}` });
  return { ok: true, number: s.number };
}

// ───────────── Einreichen ─────────────

export async function command(i: ChatInputCommandInteraction) {
  if (!suggestCommandEnabled()) return i.reply({ content: "Vorschläge sind derzeit deaktiviert.", flags: MessageFlags.Ephemeral });
  const min = cfg("suggestions").minLength;
  return i.showModal(new ModalBuilder().setCustomId("sugg:submit").setTitle("Neuer Vorschlag").addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("title").setLabel("Kurzer Titel").setStyle(TextInputStyle.Short).setRequired(true).setMinLength(3).setMaxLength(100).setPlaceholder("z. B. Eigener Kanal für Mod-Showcases")),
    new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("content").setLabel("Beschreibung").setStyle(TextInputStyle.Paragraph).setRequired(true).setMinLength(Math.max(1, min)).setMaxLength(1500).setPlaceholder("Was genau schlägst du vor und warum wäre das gut für den Server?")),
  ));
}

export async function onSubmit(i: ModalSubmitInteraction) {
  const r = await create({ title: i.fields.getTextInputValue("title").trim(), content: i.fields.getTextInputValue("content").trim(), authorId: i.user.id, authorTag: i.user.globalName ?? i.user.username });
  const ch = cfg("suggestions").channelId;
  return i.reply({ content: r.ok ? `✅ Danke! Dein Vorschlag **${suggestionNo(r.number)}** steht jetzt in <#${ch}> zur Abstimmung.` : r.error, flags: MessageFlags.Ephemeral });
}

/** Nachrichten im Vorschlagskanal werden zu Vorschlägen (Original wird gelöscht). */
export async function onMessage(m: Message<true>): Promise<boolean> {
  if (!enabled("suggestions")) return false;
  const c = cfg("suggestions");
  if (!c.convertMessages || !c.channelId || m.channelId !== c.channelId || m.system) return false;
  const text = m.content.trim();
  await m.delete().catch(() => undefined);
  if (!text) return true;
  const { title, content } = splitMessage(text);
  const r = await create({ title, content, authorId: m.author.id, authorTag: m.member?.displayName ?? m.author.globalName ?? m.author.username });
  const note = r.ok
    ? `✅ Dein Vorschlag **${suggestionNo(r.number)}** wurde eingetragen und steht jetzt zur Abstimmung.`
    : `${r.error}\n\nDein Text zum Kopieren:\n>>> ${text.slice(0, 1500)}`;
  await m.author.send(note).catch(async () => {
    const hint = await m.channel.send({ content: `<@${m.author.id}> ${r.ok ? note : r.error}`, allowedMentions: { users: [m.author.id] } }).catch(() => null);
    if (hint) setTimeout(() => void hint.delete().catch(() => undefined), 15_000);
  });
  return true;
}

// ───────────── Abstimmen ─────────────

export async function onVote(i: ButtonInteraction, id: string, dir: string) {
  const s = await db.suggestion.findUnique({ where: { id } });
  if (!s) return i.reply({ content: "Diesen Vorschlag gibt es nicht mehr.", flags: MessageFlags.Ephemeral });
  if (SUGGESTION_CLOSED.includes(s.status)) return i.reply({ content: "Die Abstimmung zu diesem Vorschlag ist beendet.", flags: MessageFlags.Ephemeral });
  const value = dir === "up" ? 1 : -1;
  const mine = await db.suggestionVote.findUnique({ where: { suggestionId_userId: { suggestionId: id, userId: i.user.id } } });
  let text: string;
  if (mine?.value === value) {
    await db.suggestionVote.delete({ where: { id: mine.id } });
    text = "Deine Stimme wurde zurückgezogen.";
  } else {
    await db.suggestionVote.upsert({ where: { suggestionId_userId: { suggestionId: id, userId: i.user.id } }, create: { suggestionId: id, userId: i.user.id, value }, update: { value } });
    text = value > 0 ? "👍 Du bist **dafür**. (Erneut klicken zieht die Stimme zurück)" : "👎 Du bist **dagegen**. (Erneut klicken zieht die Stimme zurück)";
  }
  scheduleRender(id);
  return i.reply({ content: text, flags: MessageFlags.Ephemeral });
}

// ───────────── Team-Entscheidung in Discord ─────────────

async function canManage(i: ButtonInteraction | StringSelectMenuInteraction | ModalSubmitInteraction) {
  const member = i.member as GuildMember | null;
  if (isGuildAdmin(member) || memberHasRole(member, cfg("suggestions").managerRoleIds)) return true;
  const u = await linkedUser(i.user.id);
  return hasPerm(u, "bot.configure") || hasPerm(u, "bot.moderate");
}

export async function onManage(i: ButtonInteraction, id: string) {
  if (!(await canManage(i))) return i.reply({ content: "Nur das Team kann Vorschläge bearbeiten. Stimme gern mit 👍 oder 👎 ab!", flags: MessageFlags.Ephemeral });
  const s = await db.suggestion.findUnique({ where: { id }, select: { number: true, status: true } });
  if (!s) return i.reply({ content: "Diesen Vorschlag gibt es nicht mehr.", flags: MessageFlags.Ephemeral });
  const menu = new StringSelectMenuBuilder().setCustomId(`sugg:status:${id}`).setPlaceholder("Neuen Status wählen")
    .addOptions(SUGGESTION_STATUS_KEYS.map((k) => ({ label: SUGGESTION_STATUS[k].label, value: k, emoji: SUGGESTION_STATUS[k].emoji, description: SUGGESTION_STATUS[k].text, default: k === s.status })));
  return i.reply({ content: `Vorschlag **${suggestionNo(s.number)}** bearbeiten:`, components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)], flags: MessageFlags.Ephemeral });
}

export async function onStatusSelected(i: StringSelectMenuInteraction, id: string) {
  if (!(await canManage(i))) return i.reply({ content: "Keine Berechtigung.", flags: MessageFlags.Ephemeral });
  const status = i.values[0] as SuggestionStatus;
  return i.showModal(new ModalBuilder().setCustomId(`sugg:decide:${id}:${status}`).setTitle(`Status: ${SUGGESTION_STATUS[status].label}`).addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("note").setLabel("Antwort an die Community (optional)").setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(1000)),
  ));
}

export async function onDecision(i: ModalSubmitInteraction, id: string, status: string) {
  if (!(await canManage(i))) return i.reply({ content: "Keine Berechtigung.", flags: MessageFlags.Ephemeral });
  if (!SUGGESTION_STATUS_KEYS.includes(status as SuggestionStatus)) return i.reply({ content: "Ungültiger Status.", flags: MessageFlags.Ephemeral });
  const note = i.fields.getTextInputValue("note").trim() || null;
  await db.suggestion.update({ where: { id }, data: { status: status as SuggestionStatus, staffNote: note ?? undefined, decidedByTag: i.user.globalName ?? i.user.username, decidedAt: new Date() } });
  await i.reply({ content: `Status auf **${SUGGESTION_STATUS[status as SuggestionStatus].label}** gesetzt.`, flags: MessageFlags.Ephemeral });
  await afterDecision(id, true);
}

/** Nach einer Statusänderung: Nachricht aktualisieren, im Thread posten, Ersteller benachrichtigen. */
export async function afterDecision(id: string, notify: boolean) {
  await publish(id);
  if (!notify) return "aktualisiert";
  const s = await db.suggestion.findUnique({ where: { id } });
  if (!s) return "gelöscht";
  const st = SUGGESTION_STATUS[s.status];
  const text = `${st.emoji} Vorschlag **${suggestionNo(s.number)} – ${s.title}** ist jetzt **${st.label}**.${s.staffNote ? `\n> ${s.staffNote.replace(/\n/g, "\n> ")}` : ""}`;
  if (s.threadId) {
    const th = await ctx.client!.channels.fetch(s.threadId).catch(() => null);
    if (th?.isThread()) {
      await th.send({ content: text, allowedMentions: { parse: [] } }).catch(() => undefined);
      if (SUGGESTION_CLOSED.includes(s.status)) { await th.setLocked(true).catch(() => undefined); await th.setArchived(true).catch(() => undefined); }
      else if (th.archived) await th.setArchived(false).catch(() => undefined);
    }
  }
  if (cfg("suggestions").dmAuthor) {
    const user = await ctx.client!.users.fetch(s.authorId).catch(() => null);
    await user?.send(text).catch(() => undefined);
  }
  return "entschieden";
}

/** Nachricht und Thread eines gelöschten Vorschlags entfernen. */
export async function removeMessage(p: { channelId?: string | null; messageId?: string | null; threadId?: string | null }) {
  if (p.threadId) { const th = await ctx.client!.channels.fetch(p.threadId).catch(() => null); if (th?.isThread()) await th.delete().catch(() => undefined); }
  const ch = await textChannel(p.channelId);
  if (ch && p.messageId) await ch.messages.delete(p.messageId).catch(() => undefined);
  return "gelöscht";
}
