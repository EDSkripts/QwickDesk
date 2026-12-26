/**
 * KI-Assistent im Discord: /frage, Erwähnung des Bots oder eigene KI-Kanäle.
 * Schutz: erlaubte Rollen, Abklingzeit und Tageslimit pro Nutzer. Jede Frage landet im Verlauf (AiChatLog).
 */
import {
  ChannelType, MessageFlags, SlashCommandBuilder, type ChatInputCommandInteraction, type GuildMember, type Message,
} from "discord.js";
import { t } from "@/lib/i18n";
import { aiErrorMessage, AiNotConfiguredError, askAssistant, type AskResult } from "@/lib/ai/assistant";
import { db } from "@/lib/server/db";
import { recordError } from "@/lib/server/events";
import { ctx } from "../context";
import { splitMessage } from "@/lib/bot/split-message";
import { cfg, enabled } from "./state";
import { localize } from "../localize";

export const AI_COMMAND = localize(new SlashCommandBuilder().setName("frage").setDescription("Stell dem KI-Assistenten eine Frage")
  .addStringOption((o) => o.setName("frage").setDescription("Was möchtest du wissen?").setRequired(true).setMaxLength(1000))
  .setDMPermission(false).toJSON());

export const aiCommandEnabled = () => enabled("ai") && cfg("ai").slashCommand;

const lastAsk = new Map<string, number>();

/** Darf dieses Mitglied fragen? Liefert einen Hinweistext, wenn nicht. */
async function gate(member: GuildMember | null, userId: string): Promise<string | null> {
  const c = cfg("ai");
  if (c.allowedRoleIds.length && !c.allowedRoleIds.some((r) => member?.roles.cache.has(r))) return t("Der KI-Assistent ist nur für bestimmte Rollen freigegeben.");
  const last = lastAsk.get(userId) ?? 0;
  const wait = Math.ceil((last + c.cooldownSec * 1000 - Date.now()) / 1000);
  if (wait > 0) return t("Bitte warte noch {0} Sekunde{1} bis zur nächsten Frage.", wait, wait === 1 ? "" : "n");
  if (c.dailyLimit > 0) {
    const today = await db.aiChatLog.count({ where: { discordUserId: userId, createdAt: { gte: new Date(Date.now() - 86_400_000) }, error: null } });
    if (today >= c.dailyLimit) return t("Du hast dein Limit von {0} Fragen pro Tag erreicht. Morgen geht es weiter!", c.dailyLimit);
  }
  return null;
}

function format(r: AskResult, max: number) {
  let out = r.text.replace(/@(everyone|here)/g, "@\u200b$1");
  if (r.sources.length) out += t("\n\n-# Quellen: {0}", r.sources.map((s) => `[${s.title.slice(0, 60).replace(/[[\]]/g, "")}](<${s.url}>)`).join(" · "));
  return out.length > max + 400 ? `${out.slice(0, max + 399)}…` : out;
}

async function history(channel: Message["channel"], beforeId: string | undefined) {
  const n = cfg("ai").contextMessages;
  if (!n || !("messages" in channel)) return [];
  const msgs = await channel.messages.fetch({ limit: n, ...(beforeId ? { before: beforeId } : {}) }).catch(() => null);
  if (!msgs) return [];
  return [...msgs.values()].reverse().map((m) => ({ author: m.member?.displayName ?? m.author.username, content: m.cleanContent }));
}

async function run(opts: { userId: string; tag: string; name: string; channelId: string; channelName: string; serverName: string; question: string; hist: { author: string; content: string }[] }) {
  const c = cfg("ai");
  lastAsk.set(opts.userId, Date.now());
  try {
    const r = await askAssistant(c, { question: opts.question, askerName: opts.name, serverName: opts.serverName, channelName: opts.channelName, history: opts.hist });
    await db.aiChatLog.create({ data: {
      discordUserId: opts.userId, discordUserTag: opts.tag, channelId: opts.channelId, question: opts.question.slice(0, 4000), answer: r.text.slice(0, 8000), model: r.model,
      inputTokens: r.usage.input, outputTokens: r.usage.output, cacheReadTokens: r.usage.cacheRead, cacheWriteTokens: r.usage.cacheWrite, webSearches: r.usage.webSearches,
      error: r.refused ? "abgelehnt" : null,
    } });
    return format(r, c.maxAnswerChars);
  } catch (e) {
    lastAsk.delete(opts.userId);
    await db.aiChatLog.create({ data: { discordUserId: opts.userId, discordUserTag: opts.tag, channelId: opts.channelId, question: opts.question.slice(0, 4000), model: c.model, error: e instanceof Error ? e.message.slice(0, 500) : String(e) } }).catch(() => undefined);
    if (!(e instanceof AiNotConfiguredError)) await recordError("bot", e, "KI-Assistent");
    return `⚠️ ${aiErrorMessage(e)}`;
  }
}

export async function command(i: ChatInputCommandInteraction) {
  if (!enabled("ai")) return i.reply({ content: t("Der KI-Assistent ist ausgeschaltet."), flags: MessageFlags.Ephemeral });
  const member = (i.member as GuildMember | null) ?? null;
  const blocked = await gate(member, i.user.id);
  if (blocked) return i.reply({ content: blocked, flags: MessageFlags.Ephemeral });
  await i.deferReply();
  const question = i.options.getString("question", true);
  const channel = i.channel;
  const text = await run({
    userId: i.user.id, tag: i.user.tag, name: member?.displayName ?? i.user.username, channelId: i.channelId,
    channelName: channel && "name" in channel ? channel.name ?? "" : "", serverName: i.guild?.name ?? "", question,
    hist: channel ? await history(channel as Message["channel"], undefined) : [],
  });
  const [first, ...rest] = splitMessage(`> ${question.slice(0, 300).replace(/\n/g, " ")}\n\n${text}`);
  await i.editReply({ content: first, allowedMentions: { parse: [] } });
  for (const p of rest) await i.followUp({ content: p, allowedMentions: { parse: [] } });
}

/** Erwähnung des Bots oder Nachricht in einem KI-Kanal. Gibt true zurück, wenn beantwortet. */
export async function onMessage(m: Message<true>): Promise<boolean> {
  if (!enabled("ai")) return false;
  const c = cfg("ai");
  const me = ctx.client?.user?.id;
  const mentioned = !!me && c.answerOnMention && m.mentions.users.has(me) && !m.mentions.everyone;
  const inAiChannel = c.channelIds.includes(m.channelId) || (m.channel.isThread() && !!m.channel.parentId && c.channelIds.includes(m.channel.parentId));
  if (!mentioned && !inAiChannel) return false;
  const question = m.content.replace(new RegExp(`<@!?${me}>`, "g"), "").trim();
  if (!question || m.channel.type === ChannelType.GuildVoice && !inAiChannel) return false;

  const blocked = await gate(m.member, m.author.id);
  if (blocked) {
    const r = await m.reply({ content: blocked, allowedMentions: { repliedUser: false } }).catch(() => null);
    if (r) setTimeout(() => void r.delete().catch(() => undefined), 10_000);
    return true;
  }
  await m.channel.sendTyping().catch(() => undefined);
  const typing = setInterval(() => void m.channel.sendTyping().catch(() => undefined), 8_000);
  try {
    const text = await run({
      userId: m.author.id, tag: m.author.tag, name: m.member?.displayName ?? m.author.username, channelId: m.channelId,
      channelName: "name" in m.channel ? m.channel.name : "", serverName: m.guild.name, question, hist: await history(m.channel, m.id),
    });
    const [first, ...rest] = splitMessage(text);
    let last = await m.reply({ content: first, allowedMentions: { parse: [], repliedUser: true } });
    for (const p of rest) last = await last.reply({ content: p, allowedMentions: { parse: [], repliedUser: false } });
  } finally {
    clearInterval(typing);
  }
  return true;
}
