import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags,
  type ButtonInteraction, type ChatInputCommandInteraction, type GuildMember,
} from "discord.js";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { recordError, recordEvent } from "@/lib/server/events";
import { hasPerm, linkedUser, memberHasRole, isGuildAdmin } from "../perms";
import { textChannel } from "./common";
import { cfg, enabled } from "./state";

const NUM = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"];
const bar = (pct: number) => "█".repeat(Math.round(pct / 10)) + "░".repeat(10 - Math.round(pct / 10));

async function payload(pollId: string) {
  const p = await db.poll.findUnique({ where: { id: pollId }, include: { votes: { select: { option: true, userId: true } } } });
  if (!p) return null;
  const counts = p.options.map((_, i) => p.votes.filter((v) => v.option === i).length);
  const total = counts.reduce((a, b) => a + b, 0);
  const voters = new Set(p.votes.map((v) => v.userId)).size;
  const closed = !!p.closedAt;
  const winner = closed && total ? Math.max(...counts) : -1;
  const lines = p.options.map((o, i) => {
    const pct = total ? Math.round((counts[i] / total) * 100) : 0;
    return `${NUM[i]} **${o}**${counts[i] === winner ? " 🏆" : ""}\n\`${bar(pct)}\` ${pct} % · ${counts[i]} ${counts[i] === 1 ? t("Stimme") : t("Stimmen")}`;
  });
  const meta = [
    t("👥 {0} Teilnehmende", voters),
    p.multiple ? t("☑️ Mehrfachauswahl") : t("🔘 Eine Antwort"),
    closed ? t("🔒 Beendet") : p.endsAt ? t("⏰ Endet <t:{0}:R>", Math.floor(p.endsAt.getTime() / 1000)) : t("♾️ Kein Enddatum"),
  ].join(" · ");
  const embed = new EmbedBuilder()
    .setColor(closed ? 0x64748b : 0x3f90ff)
    .setAuthor({ name: closed ? t("📊 Umfrage – Ergebnis") : t("📊 Umfrage") })
    .setTitle(p.question)
    .setDescription(`${lines.join("\n\n")}\n\n${meta}`)
    .setFooter({ text: t("Erstellt von {0}", p.createdByTag) })
    .setTimestamp(p.createdAt);
  const rows: ActionRowBuilder<ButtonBuilder>[] = [];
  for (let i = 0; i < p.options.length; i += 5) {
    rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(p.options.slice(i, i + 5).map((o, j) =>
      new ButtonBuilder().setCustomId(`poll:vote:${p.id}:${i + j}`).setStyle(ButtonStyle.Secondary).setEmoji(NUM[i + j]).setLabel(o.slice(0, 40)).setDisabled(closed))));
  }
  return { p, data: { embeds: [embed], components: rows, allowedMentions: { parse: [] as [] } } };
}

export async function publish(pollId: string) {
  const r = await payload(pollId);
  if (!r) return t("gelöscht");
  const ch = await textChannel(r.p.channelId);
  if (!ch) throw new Error(t("Kanal für die Umfrage nicht gefunden"));
  const msg = r.p.messageId ? await ch.messages.fetch(r.p.messageId).catch(() => null) : null;
  if (msg) { await msg.edit(r.data); return "aktualisiert"; }
  const sent = await ch.send(r.data);
  await db.poll.update({ where: { id: pollId }, data: { messageId: sent.id } });
  return "gepostet";
}

// Bei vielen Stimmen nicht jede einzeln rendern
const pending = new Map<string, NodeJS.Timeout>();
export function scheduleRender(pollId: string, delay = 1500) {
  if (pending.has(pollId)) return;
  pending.set(pollId, setTimeout(() => {
    pending.delete(pollId);
    void publish(pollId).catch((e) => recordError("bot", e, "Umfrage aktualisieren"));
  }, delay));
}

export async function onVote(i: ButtonInteraction, pollId: string, option: number) {
  const p = await db.poll.findUnique({ where: { id: pollId } });
  if (!p) return i.reply({ content: t("Diese Umfrage existiert nicht mehr."), flags: MessageFlags.Ephemeral });
  if (p.closedAt || (p.endsAt && p.endsAt < new Date())) return i.reply({ content: t("Diese Umfrage ist bereits beendet."), flags: MessageFlags.Ephemeral });
  if (option < 0 || option >= p.options.length) return i.reply({ content: t("Ungültige Antwort."), flags: MessageFlags.Ephemeral });
  const mine = await db.pollVote.findMany({ where: { pollId, userId: i.user.id } });
  let text: string;
  if (mine.some((v) => v.option === option)) {
    await db.pollVote.deleteMany({ where: { pollId, userId: i.user.id, option } });
    text = t("Stimme für **{0}** zurückgezogen.", p.options[option]);
  } else {
    if (!p.multiple) await db.pollVote.deleteMany({ where: { pollId, userId: i.user.id } });
    await db.pollVote.create({ data: { pollId, userId: i.user.id, option } });
    text = t("✅ Du hast für **{0}** gestimmt.{1}", p.options[option], p.multiple ? "" : t(" (Erneut klicken zum Zurückziehen)"));
  }
  scheduleRender(pollId);
  return i.reply({ content: text, flags: MessageFlags.Ephemeral });
}

/** Abgelaufene Umfragen schließen (läuft alle 30 s). */
export async function closeExpired() {
  const due = await db.poll.findMany({ where: { closedAt: null, endsAt: { lte: new Date() } }, select: { id: true, question: true } });
  for (const p of due) {
    await db.poll.update({ where: { id: p.id }, data: { closedAt: new Date() } });
    await publish(p.id).catch((e) => recordError("bot", e, "Umfrage abschließen"));
  }
}

export async function command(i: ChatInputCommandInteraction) {
  if (!enabled("polls")) return i.reply({ content: t("Umfragen sind derzeit deaktiviert."), flags: MessageFlags.Ephemeral });
  const member = i.member as GuildMember | null;
  const allowed = isGuildAdmin(member) || memberHasRole(member, cfg("polls").managerRoleIds) || hasPerm(await linkedUser(i.user.id), "bot.configure");
  if (!allowed) return i.reply({ content: t("Du darfst keine Umfragen erstellen."), flags: MessageFlags.Ephemeral });
  const question = i.options.getString("question", true);
  const options = i.options.getString("answers", true).split(/[;|]/).map((s) => s.trim()).filter(Boolean).slice(0, 10);
  if (options.length < 2) return i.reply({ content: t("Bitte mindestens zwei Antworten angeben, getrennt mit `;`."), flags: MessageFlags.Ephemeral });
  const hours = i.options.getInteger("duration") ?? 24;
  const poll = await db.poll.create({
    data: {
      question, options, channelId: i.channelId, multiple: i.options.getBoolean("multiple") ?? false,
      endsAt: hours ? new Date(Date.now() + hours * 3_600_000) : null, createdById: i.user.id, createdByTag: i.user.globalName ?? i.user.username,
    },
  });
  await i.reply({ content: t("Umfrage wird erstellt …"), flags: MessageFlags.Ephemeral });
  await publish(poll.id);
  await recordEvent({ type: "poll_created", category: "communication", module: "Umfragen", actor: { id: null, label: i.user.username }, source: "DISCORD", report: false, summary: t("Umfrage „{0}“ in Discord erstellt", question) });
}
