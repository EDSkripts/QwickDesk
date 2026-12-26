/**
 * Vorschläge: Knopf in der Anleitung (immer letzte Nachricht), /vorschlag oder einfach in den Kanal schreiben.
 * Die Community stimmt per Button ab, unter jedem Vorschlag entsteht ein Thread.
 * Das Team nimmt an oder lehnt ab (Discord oder Dashboard), der Ersteller kann bis dahin bearbeiten.
 */
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, ModalBuilder, SlashCommandBuilder, StringSelectMenuBuilder,
  TextInputBuilder, TextInputStyle, ThreadAutoArchiveDuration,
  type ButtonInteraction, type ChatInputCommandInteraction, type GuildMember, type Message, type ModalSubmitInteraction, type StringSelectMenuInteraction,
} from "discord.js";
import { t as tt } from "@/lib/i18n";
import type { SuggestionStatus } from "@/generated/prisma/client";
import { db } from "@/lib/server/db";
import { recordError, recordEvent } from "@/lib/server/events";
import { SUGGESTION_CLOSED, SUGGESTION_STATUS, SUGGESTION_STATUS_KEYS, approval, splitMessage, suggestionNo } from "@/lib/suggestions";
import { COLORS, ctx } from "../context";
import { hasPerm, isGuildAdmin, linkedUser, memberHasRole } from "../perms";
import { localize } from "../localize";
import { textChannel } from "./common";
import { cfg, enabled, getBotState, setBotState } from "./state";

export const SUGGEST_COMMAND = localize(new SlashCommandBuilder().setName("vorschlag").setDescription("Einen Vorschlag für den Server einreichen").setDMPermission(false).toJSON());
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
    .setAuthor({ name: tt("💡 Vorschlag {0} · von {1}", suggestionNo(s.number), s.authorTag) })
    .setTitle(s.title.slice(0, 256))
    .setDescription(s.content.slice(0, 3500))
    .addFields(
      { name: "Status", value: `${st.emoji} **${st.label}** – ${st.text}`, inline: false },
      { name: tt("Abstimmung"), value: pct === null ? tt("Noch keine Stimmen – sei die erste Person!") : tt("`{0}` **{1} %** Zustimmung · 👍 {2} · 👎 {3}", bar(pct), pct, up, down), inline: false },
    )
    .setFooter({ text: `${closed ? tt("Abstimmung beendet") : tt("Stimme mit 👍 / 👎 ab · erneut klicken zieht die Stimme zurück")}${s.editedAt ? " · bearbeitet" : ""}` })
    .setTimestamp(s.createdAt);
  if (s.staffNote) embed.addFields({ name: tt("Antwort des Teams{0}", s.decidedByTag ? ` (${s.decidedByTag})` : ""), value: s.staffNote.slice(0, 1000) });
  const vote = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`sugg:vote:${s.id}:up`).setStyle(ButtonStyle.Success).setEmoji("👍").setLabel(String(up)).setDisabled(closed),
    new ButtonBuilder().setCustomId(`sugg:vote:${s.id}:down`).setStyle(ButtonStyle.Danger).setEmoji("👎").setLabel(String(down)).setDisabled(closed),
  );
  if (cfg("suggestions").allowAuthorEdit) vote.addComponents(new ButtonBuilder().setCustomId(`sugg:edit:${s.id}`).setStyle(ButtonStyle.Secondary).setEmoji("✏️").setLabel(tt("Bearbeiten")).setDisabled(closed));
  const team = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`sugg:accept:${s.id}`).setStyle(ButtonStyle.Success).setEmoji("✅").setLabel(tt("Annehmen")).setDisabled(s.status === "ACCEPTED"),
    new ButtonBuilder().setCustomId(`sugg:reject:${s.id}`).setStyle(ButtonStyle.Danger).setEmoji("❌").setLabel(tt("Ablehnen")).setDisabled(s.status === "REJECTED"),
    new ButtonBuilder().setCustomId(`sugg:manage:${s.id}`).setStyle(ButtonStyle.Secondary).setEmoji("⚙️").setLabel(tt("Weitere Status")),
  );
  return { s, data: { embeds: [embed], components: [vote, team], allowedMentions: { parse: [] as [] } } };
}

// ───────────── Anleitung (immer letzte Nachricht) ─────────────

const GUIDE_KEY = "suggestions.guide";
type GuideState = { channelId: string | null; messageId: string | null };

function guidePayload() {
  const c = cfg("suggestions");
  const embed = new EmbedBuilder().setColor(COLORS.brand).setTitle(c.guideTitle.slice(0, 256) || tt("💡 Vorschläge")).setDescription(c.guideText.slice(0, 4000) || tt("Klick unten, um einen Vorschlag einzureichen."))
    .setFooter({ text: tt("Diese Anleitung steht immer ganz unten im Kanal") });
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("sugg:new").setStyle(ButtonStyle.Primary).setEmoji("💡").setLabel((c.guideButton || tt("Vorschlag einreichen")).slice(0, 80)),
  );
  return { embeds: [embed], components: [row], allowedMentions: { parse: [] as [] } };
}

/** Anleitung posten bzw. aktualisieren. `moveToBottom` löscht sie und postet sie neu am Kanalende. */
export async function publishGuide(moveToBottom = false) {
  const ch = await textChannel(cfg("suggestions").channelId);
  if (!ch) throw new Error(tt("Vorschlagskanal nicht gefunden – bitte im Dashboard einen Kanal wählen"));
  const st = await getBotState<GuideState>(GUIDE_KEY, { channelId: null, messageId: null });
  const existing = st.messageId && st.channelId === ch.id ? await ch.messages.fetch(st.messageId).catch(() => null) : null;
  if (existing && !moveToBottom) { await existing.edit(guidePayload()); return "aktualisiert"; }
  if (existing && ch.lastMessageId === existing.id) { await existing.edit(guidePayload()); return "aktualisiert"; }
  if (existing) await existing.delete().catch(() => undefined);
  else if (st.messageId && st.channelId) await (await textChannel(st.channelId))?.messages.delete(st.messageId).catch(() => undefined);
  const msg = await ch.send(guidePayload());
  await setBotState(GUIDE_KEY, { channelId: ch.id, messageId: msg.id });
  return tt("ans Ende gesetzt");
}

let guideTimer: NodeJS.Timeout | null = null;
function scheduleGuide() {
  if (!cfg("suggestions").keepGuideAtBottom) return;
  if (guideTimer) clearTimeout(guideTimer);
  guideTimer = setTimeout(() => {
    guideTimer = null;
    void publishGuide(true).catch((e) => recordError("bot", e, "Vorschlags-Anleitung"));
  }, 2_000);
}

/** Vorschlag posten oder vorhandene Nachricht aktualisieren. */
export async function publish(id: string) {
  const r = await payload(id);
  if (!r) return tt("gelöscht");
  const channelId = r.s.channelId ?? cfg("suggestions").channelId;
  const ch = await textChannel(channelId);
  if (!ch) throw new Error(tt("Vorschlagskanal nicht gefunden"));
  const existing = r.s.messageId ? await ch.messages.fetch(r.s.messageId).catch(() => null) : null;
  if (existing) { await existing.edit(r.data); return "aktualisiert"; }
  const msg = await ch.send(r.data);
  let threadId: string | null = null;
  if (cfg("suggestions").createThread && "threads" in ch) {
    const thread = await msg.startThread({ name: `💬 ${suggestionNo(r.s.number)} ${r.s.title}`.slice(0, 100), autoArchiveDuration: ThreadAutoArchiveDuration.OneWeek }).catch(() => null);
    threadId = thread?.id ?? null;
  }
  await db.suggestion.update({ where: { id }, data: { channelId: ch.id, messageId: msg.id, threadId } });
  scheduleGuide();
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
  if (!c.channelId) return { ok: false, error: tt("Es ist noch kein Vorschlagskanal eingerichtet.") };
  if (input.content.length < c.minLength) return { ok: false, error: tt("Bitte beschreibe deinen Vorschlag etwas genauer (mindestens {0} Zeichen).", c.minLength) };
  if (c.cooldownMin > 0) {
    const last = await db.suggestion.findFirst({ where: { authorId: input.authorId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    const wait = last ? last.createdAt.getTime() + c.cooldownMin * 60_000 - Date.now() : 0;
    if (wait > 0) return { ok: false, error: tt("Du kannst in {0} Minute(n) wieder einen Vorschlag einreichen.", Math.ceil(wait / 60_000)) };
  }
  const s = await db.suggestion.create({ data: { ...input, title: input.title.slice(0, 120), content: input.content.slice(0, 3500), channelId: c.channelId } });
  await publish(s.id);
  await recordEvent({ type: "suggestion_created", category: "communication", module: "Vorschläge", actor: { id: null, label: input.authorTag }, source: "DISCORD", report: false, summary: tt("Neuer Vorschlag {0}: {1}", suggestionNo(s.number), s.title) });
  return { ok: true, number: s.number };
}

// ───────────── Einreichen ─────────────

/** Formular für neue oder bearbeitete Vorschläge – Texte kommen aus dem Dashboard. */
function form(customId: string, title: string, values?: { title: string; content: string }) {
  const c = cfg("suggestions");
  const t = new TextInputBuilder().setCustomId("title").setLabel((c.titleLabel || tt("Kurzer Titel")).slice(0, 45)).setStyle(TextInputStyle.Short).setRequired(true).setMinLength(3).setMaxLength(100);
  const d = new TextInputBuilder().setCustomId("content").setLabel((c.contentLabel || tt("Beschreibung")).slice(0, 45)).setStyle(TextInputStyle.Paragraph).setRequired(true).setMinLength(Math.max(1, c.minLength)).setMaxLength(1500);
  if (c.titlePlaceholder) t.setPlaceholder(c.titlePlaceholder.slice(0, 100));
  if (c.contentPlaceholder) d.setPlaceholder(c.contentPlaceholder.slice(0, 100));
  if (values) { t.setValue(values.title.slice(0, 100)); d.setValue(values.content.slice(0, 1500)); }
  return new ModalBuilder().setCustomId(customId).setTitle(title.slice(0, 45)).addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(t),
    new ActionRowBuilder<TextInputBuilder>().addComponents(d),
  );
}

export async function command(i: ChatInputCommandInteraction | ButtonInteraction) {
  if (!suggestCommandEnabled()) return i.reply({ content: tt("Vorschläge sind derzeit deaktiviert."), flags: MessageFlags.Ephemeral });
  return i.showModal(form("sugg:submit", cfg("suggestions").formTitle || tt("Neuer Vorschlag")));
}

// ───────────── Eigenen Vorschlag bearbeiten ─────────────

export async function onEdit(i: ButtonInteraction, id: string) {
  const s = await db.suggestion.findUnique({ where: { id } });
  if (!s) return i.reply({ content: tt("Diesen Vorschlag gibt es nicht mehr."), flags: MessageFlags.Ephemeral });
  if (!cfg("suggestions").allowAuthorEdit) return i.reply({ content: tt("Vorschläge können derzeit nicht bearbeitet werden."), flags: MessageFlags.Ephemeral });
  if (s.authorId !== i.user.id) return i.reply({ content: tt("Nur die Person, die den Vorschlag eingereicht hat, kann ihn bearbeiten."), flags: MessageFlags.Ephemeral });
  if (SUGGESTION_CLOSED.includes(s.status)) return i.reply({ content: tt("Über diesen Vorschlag wurde schon entschieden – er kann nicht mehr bearbeitet werden."), flags: MessageFlags.Ephemeral });
  return i.showModal(form(`sugg:editsave:${id}`, tt("Vorschlag {0} bearbeiten", suggestionNo(s.number)), { title: s.title, content: s.content }));
}

export async function onEditSubmit(i: ModalSubmitInteraction, id: string) {
  const s = await db.suggestion.findUnique({ where: { id } });
  if (!s || s.authorId !== i.user.id) return i.reply({ content: tt("Dieser Vorschlag kann nicht bearbeitet werden."), flags: MessageFlags.Ephemeral });
  if (SUGGESTION_CLOSED.includes(s.status)) return i.reply({ content: tt("Über diesen Vorschlag wurde inzwischen entschieden."), flags: MessageFlags.Ephemeral });
  const title = i.fields.getTextInputValue("title").trim().slice(0, 120);
  const content = i.fields.getTextInputValue("content").trim().slice(0, 3500);
  const min = cfg("suggestions").minLength;
  if (content.length < min) return i.reply({ content: tt("Bitte beschreibe deinen Vorschlag etwas genauer (mindestens {0} Zeichen).", min), flags: MessageFlags.Ephemeral });
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  await db.suggestion.update({ where: { id }, data: { title, content, editedAt: new Date() } });
  await i.editReply({ content: tt("✏️ Vorschlag **{0}** wurde aktualisiert.", suggestionNo(s.number)) });
  await publish(id);
  if (s.threadId && title !== s.title) {
    const th = await ctx.client!.channels.fetch(s.threadId).catch(() => null);
    if (th?.isThread()) await th.setName(`💬 ${suggestionNo(s.number)} ${title}`.slice(0, 100)).catch(() => undefined);
  }
  await recordEvent({ type: "suggestion_edited", category: "communication", module: "Vorschläge", actor: { id: null, label: s.authorTag }, source: "DISCORD", report: false, summary: tt("Vorschlag {0} vom Ersteller bearbeitet", suggestionNo(s.number)) });
}

export async function onSubmit(i: ModalSubmitInteraction) {
  // sofort bestätigen – Posten, Thread und Anleitung verschieben dauern oft länger als Discords 3 Sekunden
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const r = await create({ title: i.fields.getTextInputValue("title").trim(), content: i.fields.getTextInputValue("content").trim(), authorId: i.user.id, authorTag: i.user.globalName ?? i.user.username });
  const ch = cfg("suggestions").channelId;
  return i.editReply({ content: r.ok ? tt("✅ Danke! Dein Vorschlag **{0}** steht jetzt in <#{1}> zur Abstimmung.", suggestionNo(r.number), ch) : r.error });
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
    ? tt("✅ Dein Vorschlag **{0}** wurde eingetragen und steht jetzt zur Abstimmung.", suggestionNo(r.number))
    : tt("{0}\n\nDein Text zum Kopieren:\n>>> {1}", r.error, text.slice(0, 1500));
  await m.author.send(note).catch(async () => {
    const hint = await m.channel.send({ content: `<@${m.author.id}> ${r.ok ? note : r.error}`, allowedMentions: { users: [m.author.id] } }).catch(() => null);
    if (hint) setTimeout(() => void hint.delete().catch(() => undefined), 15_000);
  });
  return true;
}

// ───────────── Abstimmen ─────────────

export async function onVote(i: ButtonInteraction, id: string, dir: string) {
  const s = await db.suggestion.findUnique({ where: { id } });
  if (!s) return i.reply({ content: tt("Diesen Vorschlag gibt es nicht mehr."), flags: MessageFlags.Ephemeral });
  if (SUGGESTION_CLOSED.includes(s.status)) return i.reply({ content: tt("Die Abstimmung zu diesem Vorschlag ist beendet."), flags: MessageFlags.Ephemeral });
  const value = dir === "up" ? 1 : -1;
  const mine = await db.suggestionVote.findUnique({ where: { suggestionId_userId: { suggestionId: id, userId: i.user.id } } });
  let text: string;
  if (mine?.value === value) {
    await db.suggestionVote.delete({ where: { id: mine.id } });
    text = tt("Deine Stimme wurde zurückgezogen.");
  } else {
    await db.suggestionVote.upsert({ where: { suggestionId_userId: { suggestionId: id, userId: i.user.id } }, create: { suggestionId: id, userId: i.user.id, value }, update: { value } });
    text = value > 0 ? tt("👍 Du bist **dafür**. (Erneut klicken zieht die Stimme zurück)") : tt("👎 Du bist **dagegen**. (Erneut klicken zieht die Stimme zurück)");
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
  if (!(await canManage(i))) return i.reply({ content: tt("Nur das Team kann Vorschläge bearbeiten. Stimme gern mit 👍 oder 👎 ab!"), flags: MessageFlags.Ephemeral });
  const s = await db.suggestion.findUnique({ where: { id }, select: { number: true, status: true } });
  if (!s) return i.reply({ content: tt("Diesen Vorschlag gibt es nicht mehr."), flags: MessageFlags.Ephemeral });
  const menu = new StringSelectMenuBuilder().setCustomId(`sugg:status:${id}`).setPlaceholder(tt("Neuen Status wählen"))
    .addOptions(SUGGESTION_STATUS_KEYS.map((k) => ({ label: SUGGESTION_STATUS[k].label, value: k, emoji: SUGGESTION_STATUS[k].emoji, description: SUGGESTION_STATUS[k].text, default: k === s.status })));
  return i.reply({ content: tt("Vorschlag **{0}** bearbeiten:", suggestionNo(s.number)), components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)], flags: MessageFlags.Ephemeral });
}

/** „✅ Annehmen“ / „❌ Ablehnen“ direkt am Vorschlag – nur für das Team. */
export async function onQuickDecision(i: ButtonInteraction, id: string, status: "ACCEPTED" | "REJECTED") {
  if (!(await canManage(i))) return i.reply({ content: tt("Nur Teammitglieder mit den passenden Rechten können Vorschläge annehmen oder ablehnen. Stimme gern mit 👍 oder 👎 ab!"), flags: MessageFlags.Ephemeral });
  return decisionModal(i, id, status);
}

function decisionModal(i: ButtonInteraction | StringSelectMenuInteraction, id: string, status: SuggestionStatus) {
  return i.showModal(new ModalBuilder().setCustomId(`sugg:decide:${id}:${status}`).setTitle(`Status: ${SUGGESTION_STATUS[status].label}`).addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("note").setLabel(tt("Antwort an die Community (optional)")).setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(1000)),
  ));
}

export async function onStatusSelected(i: StringSelectMenuInteraction, id: string) {
  if (!(await canManage(i))) return i.reply({ content: tt("Keine Berechtigung."), flags: MessageFlags.Ephemeral });
  const status = i.values[0] as SuggestionStatus;
  return decisionModal(i, id, status);
}

export async function onDecision(i: ModalSubmitInteraction, id: string, status: string) {
  if (!(await canManage(i))) return i.reply({ content: tt("Keine Berechtigung."), flags: MessageFlags.Ephemeral });
  if (!SUGGESTION_STATUS_KEYS.includes(status as SuggestionStatus)) return i.reply({ content: tt("Ungültiger Status."), flags: MessageFlags.Ephemeral });
  const note = i.fields.getTextInputValue("note").trim() || null;
  await db.suggestion.update({ where: { id }, data: { status: status as SuggestionStatus, staffNote: note ?? undefined, decidedByTag: i.user.globalName ?? i.user.username, decidedAt: new Date() } });
  await i.reply({ content: tt("Status auf **{0}** gesetzt.", SUGGESTION_STATUS[status as SuggestionStatus].label), flags: MessageFlags.Ephemeral });
  await afterDecision(id, true);
}

/** Nach einer Statusänderung: Nachricht aktualisieren, im Thread posten, Ersteller benachrichtigen. */
export async function afterDecision(id: string, notify: boolean) {
  await publish(id);
  if (!notify) return "aktualisiert";
  const s = await db.suggestion.findUnique({ where: { id } });
  if (!s) return tt("gelöscht");
  const st = SUGGESTION_STATUS[s.status];
  const text = tt("{0} Vorschlag **{1} – {2}** ist jetzt **{3}**.{4}", st.emoji, suggestionNo(s.number), s.title, st.label, s.staffNote ? `\n> ${s.staffNote.replace(/\n/g, "\n> ")}` : "");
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
  return tt("gelöscht");
}
