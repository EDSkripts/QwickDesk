/**
 * Bewertungen: Panel im Bewertungskanal mit 1–5 Sternen. Klick → Formular für den Kommentar →
 * der Bot postet die Bewertung. Eine Bewertung pro Person (optional änderbar).
 */
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle,
  type ButtonInteraction, type GuildMember, type ModalSubmitInteraction,
} from "discord.js";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { recordError, recordEvent } from "@/lib/server/events";
import { RATING_LABEL, fmtAvg, ratingColor, reviewNo, reviewSummary, stars } from "@/lib/reviews";
import { COLORS } from "../context";
import { memberHasRole } from "../perms";
import { textChannel } from "./common";
import { cfg, enabled, getBotState, setBotState } from "./state";

type PanelState = { channelId: string | null; messageId: string | null };
const PANEL_KEY = "reviews.panel";

async function summary() {
  const rows = await db.review.findMany({ where: { hidden: false }, select: { rating: true } });
  return reviewSummary(rows.map((r) => r.rating));
}

async function panelPayload() {
  const c = cfg("reviews");
  const s = await summary();
  const bars = s.dist.map((d) => {
    const pct = s.count ? Math.round((d.count / s.count) * 100) : 0;
    return `\`${d.stars}★\` ${"█".repeat(Math.round(pct / 10))}${"░".repeat(10 - Math.round(pct / 10))} ${d.count}`;
  }).join("\n");
  const embed = new EmbedBuilder()
    .setColor(COLORS.brand)
    .setTitle(c.panelTitle.slice(0, 256))
    .setDescription(c.panelText.slice(0, 1500))
    .addFields(
      { name: t("Gesamtbewertung"), value: s.count ? `**${fmtAvg(s.avg)}** / 5  ${stars(Math.round(s.avg ?? 0))}\naus ${s.count} ${s.count === 1 ? t("Bewertung") : t("Bewertungen")}` : t("Noch keine Bewertungen – sei die erste Person!"), inline: true },
      ...(s.count ? [{ name: t("Verteilung"), value: bars, inline: true }] : []),
    )
    .setFooter({ text: c.allowEdit ? t("Klick auf die Sterne · deine Bewertung kannst du jederzeit ändern") : t("Klick auf die Sterne · eine Bewertung pro Person") });
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    [1, 2, 3, 4, 5].map((n) => new ButtonBuilder().setCustomId(`rev:rate:${n}`).setLabel(`${n} ${n === 1 ? t("Stern") : t("Sterne")}`).setEmoji("⭐").setStyle(n >= 4 ? ButtonStyle.Success : n === 3 ? ButtonStyle.Primary : ButtonStyle.Secondary)),
  );
  return { embeds: [embed], components: [row], allowedMentions: { parse: [] as [] } };
}

/** Panel posten oder aktualisieren. `moveToBottom` löscht es und postet es neu am Kanalende. */
export async function publishPanel(moveToBottom = false) {
  const c = cfg("reviews");
  const ch = await textChannel(c.channelId);
  if (!ch) throw new Error(t("Bewertungskanal nicht gefunden – bitte im Dashboard einen Kanal wählen"));
  const st = await getBotState<PanelState>(PANEL_KEY, { channelId: null, messageId: null });
  const data = await panelPayload();
  const existing = st.messageId && st.channelId === ch.id ? await ch.messages.fetch(st.messageId).catch(() => null) : null;
  if (existing && !moveToBottom) { await existing.edit(data); return "aktualisiert"; }
  if (existing) await existing.delete().catch(() => undefined);
  else if (st.messageId && st.channelId) await (await textChannel(st.channelId))?.messages.delete(st.messageId).catch(() => undefined);
  const msg = await ch.send(data);
  await setBotState(PANEL_KEY, { channelId: ch.id, messageId: msg.id });
  return "gepostet";
}

let panelTimer: NodeJS.Timeout | null = null;
function schedulePanel(moveToBottom: boolean) {
  if (panelTimer) clearTimeout(panelTimer);
  panelTimer = setTimeout(() => {
    panelTimer = null;
    void publishPanel(moveToBottom).catch((e) => recordError("bot", e, "Bewertungs-Panel"));
  }, 2_000);
}

function reviewEmbed(r: { number: number; userTag: string; avatarUrl: string | null; rating: number; comment: string; staffReply: string | null; createdAt: Date; updatedAt: Date }) {
  const e = new EmbedBuilder()
    .setColor(ratingColor(r.rating))
    .setAuthor({ name: r.userTag, iconURL: r.avatarUrl ?? undefined })
    .setTitle(`${stars(r.rating)}  ${RATING_LABEL[r.rating]}`)
    .setDescription(r.comment.slice(0, 3500))
    .setFooter({ text: t("Bewertung {0}{1}", reviewNo(r.number), r.updatedAt.getTime() - r.createdAt.getTime() > 60_000 ? " · bearbeitet" : "") })
    .setTimestamp(r.updatedAt);
  if (r.staffReply) e.addFields({ name: t("💬 Antwort des Teams"), value: r.staffReply.slice(0, 1000) });
  return e;
}

/** Bewertung posten oder ihre Nachricht aktualisieren (ausgeblendete werden entfernt). */
export async function render(id: string) {
  const r = await db.review.findUnique({ where: { id } });
  if (!r) return t("gelöscht");
  const ch = await textChannel(r.channelId ?? cfg("reviews").channelId);
  if (!ch) throw new Error(t("Bewertungskanal nicht gefunden"));
  const existing = r.messageId ? await ch.messages.fetch(r.messageId).catch(() => null) : null;
  if (r.hidden) {
    await existing?.delete().catch(() => undefined);
    await db.review.update({ where: { id }, data: { messageId: null } });
    schedulePanel(false);
    return "ausgeblendet";
  }
  const data = { embeds: [reviewEmbed(r)], allowedMentions: { parse: [] as [] } };
  if (existing) await existing.edit(data);
  else {
    const msg = await ch.send(data);
    await db.review.update({ where: { id }, data: { channelId: ch.id, messageId: msg.id } });
  }
  schedulePanel(!existing && cfg("reviews").keepPanelAtBottom);
  return existing ? "aktualisiert" : "gepostet";
}

export async function removeMessage(p: { channelId?: string | null; messageId?: string | null }) {
  const ch = await textChannel(p.channelId);
  if (ch && p.messageId) await ch.messages.delete(p.messageId).catch(() => undefined);
  schedulePanel(false);
  return t("gelöscht");
}

// ───────────── Bewerten ─────────────

export async function onRate(i: ButtonInteraction, value: string) {
  const rating = Number(value);
  if (!enabled("reviews") || !Number.isInteger(rating) || rating < 1 || rating > 5) return i.reply({ content: t("Bewertungen sind gerade nicht möglich."), flags: MessageFlags.Ephemeral });
  const c = cfg("reviews");
  if (memberHasRole(i.member as GuildMember | null, c.blockedRoleIds)) return i.reply({ content: t("Mit deiner Rolle kannst du keine Bewertung abgeben."), flags: MessageFlags.Ephemeral });
  const mine = await db.review.findUnique({ where: { userId: i.user.id } });
  if (mine && !c.allowEdit) return i.reply({ content: t("Du hast bereits bewertet ({0}). Danke dir!", stars(mine.rating)), flags: MessageFlags.Ephemeral });
  const input = new TextInputBuilder().setCustomId("comment").setLabel(t("Dein Kommentar")).setStyle(TextInputStyle.Paragraph)
    .setRequired(c.minLength > 0).setMinLength(Math.max(0, c.minLength)).setMaxLength(1000)
    .setPlaceholder(t("Was gefällt dir an unserem Server? Was können wir besser machen?"));
  if (mine) input.setValue(mine.comment.slice(0, 1000));
  return i.showModal(new ModalBuilder().setCustomId(`rev:submit:${rating}`).setTitle(`${"⭐".repeat(rating)} ${mine ? t("Bewertung ändern") : t("Bewertung abgeben")}`.slice(0, 45))
    .addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input)));
}

export async function onSubmit(i: ModalSubmitInteraction, value: string) {
  const rating = Number(value);
  const c = cfg("reviews");
  if (!enabled("reviews") || !c.channelId || !Number.isInteger(rating) || rating < 1 || rating > 5) return i.reply({ content: t("Bewertungen sind gerade nicht möglich."), flags: MessageFlags.Ephemeral });
  const comment = i.fields.getTextInputValue("comment").trim();
  if (comment.length < c.minLength) return i.reply({ content: t("Bitte schreib etwas mehr (mindestens {0} Zeichen).", c.minLength), flags: MessageFlags.Ephemeral });
  await i.deferReply({ flags: MessageFlags.Ephemeral });
  const mine = await db.review.findUnique({ where: { userId: i.user.id } });
  if (mine && !c.allowEdit) return i.editReply(t("Du hast bereits bewertet. Danke dir!"));
  const member = i.member as GuildMember | null;
  const data = { rating, comment: comment.slice(0, 1000), userTag: member?.displayName ?? i.user.globalName ?? i.user.username, avatarUrl: i.user.displayAvatarURL({ size: 128 }) };
  const r = await db.review.upsert({ where: { userId: i.user.id }, create: { userId: i.user.id, ...data, channelId: c.channelId }, update: data });
  await render(r.id).catch((e) => recordError("bot", e, "Bewertung posten"));
  await recordEvent({
    type: mine ? "review_updated" : "review_created", category: "communication", module: "Bewertungen", actor: { id: null, label: data.userTag }, source: "DISCORD", report: false,
    summary: t("{0} {1}: {2} von {3}", mine ? t("Bewertung geändert") : t("Neue Bewertung"), reviewNo(r.number), stars(rating), data.userTag),
  });
  return i.editReply(mine ? t("✅ Deine Bewertung wurde aktualisiert: {0}", stars(rating)) : t("✅ Danke für deine Bewertung! {0}", stars(rating)));
}
