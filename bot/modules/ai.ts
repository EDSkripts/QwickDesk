/**
 * KI-Assistent im Discord: /frage, Erwähnung des Bots, eigene KI-Kanäle,
 * Auto-Antworten in Tickets und Direktnachrichten an Bewerber.
 * Schutz: erlaubte Rollen, Abklingzeit und Tageslimit pro Nutzer. Jede Frage landet im Verlauf (AiChatLog).
 * Anbieter (Claude-API oder eigene KI über Ollama) wählt @/lib/ai/assistant.
 */
import {
  ChannelType, MessageFlags, SlashCommandBuilder, type ChatInputCommandInteraction, type GuildMember, type Message, type TextChannel,
} from "discord.js";
import { aiErrorMessage, AiNotConfiguredError, askAssistant, type AskInput, type AskResult } from "@/lib/ai/assistant";
import { ticketAiBlockReason } from "@/lib/ai/ticket-rules";
import { db } from "@/lib/server/db";
import { recordError } from "@/lib/server/events";
import { applicationNo, LABELS, ticketNo } from "@/lib/format";
import { ctx } from "../context";
import { splitMessage } from "@/lib/bot/split-message";
import { cfg, enabled } from "./state";

export const AI_COMMAND = new SlashCommandBuilder().setName("frage").setDescription("Stell dem KI-Assistenten eine Frage")
  .addStringOption((o) => o.setName("frage").setDescription("Was möchtest du wissen?").setRequired(true).setMaxLength(1000))
  .setDMPermission(false).toJSON();

export const aiCommandEnabled = () => enabled("ai") && cfg("ai").slashCommand;

const lastAsk = new Map<string, number>();

/** Darf dieses Mitglied fragen? Liefert einen Hinweistext, wenn nicht. */
async function gate(member: GuildMember | null, userId: string, opts: { checkRoles?: boolean } = {}): Promise<string | null> {
  const c = cfg("ai");
  if ((opts.checkRoles ?? true) && c.allowedRoleIds.length && !c.allowedRoleIds.some((r) => member?.roles.cache.has(r))) return "Der KI-Assistent ist nur für bestimmte Rollen freigegeben.";
  const last = lastAsk.get(userId) ?? 0;
  const wait = Math.ceil((last + c.cooldownSec * 1000 - Date.now()) / 1000);
  if (wait > 0) return `Bitte warte noch ${wait} Sekunde${wait === 1 ? "" : "n"} bis zur nächsten Frage.`;
  if (c.dailyLimit > 0) {
    const today = await db.aiChatLog.count({ where: { discordUserId: userId, context: "frage", createdAt: { gte: new Date(Date.now() - 86_400_000) }, error: null } });
    if (today >= c.dailyLimit) return `Du hast dein Limit von ${c.dailyLimit} Fragen pro Tag erreicht. Morgen geht es weiter!`;
  }
  return null;
}

function format(r: AskResult, max: number) {
  let out = r.text.replace(/@(everyone|here)/g, "@​$1");
  if (r.sources.length) out += `\n\n-# Quellen: ${r.sources.map((s) => `[${s.title.slice(0, 60).replace(/[[\]]/g, "")}](<${s.url}>)`).join(" · ")}`;
  return out.length > max + 400 ? `${out.slice(0, max + 399)}…` : out;
}

type RunOpts = Omit<AskInput, "askerName"> & {
  userId: string; tag: string; name: string; channelId: string;
  context: "frage" | "ticket" | "bewerbung";
  onQueued?: (ahead: number) => void;
};

/** Fragt die KI, schreibt den Verlauf und liefert den fertigen Discord-Text (oder null bei Fehler, wenn quiet). */
async function run(o: RunOpts, quiet = false): Promise<string | null> {
  const c = cfg("ai");
  if (o.context === "frage") lastAsk.set(o.userId, Date.now());
  try {
    const r = await askAssistant(c, { ...o, askerName: o.name }, { onQueued: o.onQueued });
    await db.aiChatLog.create({ data: {
      discordUserId: o.userId, discordUserTag: o.tag, channelId: o.channelId, question: o.question.slice(0, 4000), answer: r.text.slice(0, 8000), model: r.model,
      inputTokens: r.usage.input, outputTokens: r.usage.output, cacheReadTokens: r.usage.cacheRead, cacheWriteTokens: r.usage.cacheWrite, webSearches: r.usage.webSearches,
      error: r.refused ? "abgelehnt" : null, provider: r.provider, context: o.context, durationMs: r.durationMs,
    } });
    return format(r, c.maxAnswerChars);
  } catch (e) {
    lastAsk.delete(o.userId);
    await db.aiChatLog.create({ data: {
      discordUserId: o.userId, discordUserTag: o.tag, channelId: o.channelId, question: o.question.slice(0, 4000),
      model: c.provider === "local" ? c.localModel : c.model, provider: c.provider, context: o.context, error: e instanceof Error ? e.message.slice(0, 500) : String(e),
    } }).catch(() => undefined);
    if (!(e instanceof AiNotConfiguredError)) await recordError("bot", e, `KI-Assistent (${o.context})`);
    return quiet ? null : `⚠️ ${aiErrorMessage(e)}`;
  }
}

const queuedNote = (ahead: number) => `⏳ Ich beantworte gerade noch ${ahead === 1 ? "eine andere Frage" : `${ahead} andere Fragen`} – du bist gleich dran.`;

async function history(channel: Message["channel"], beforeId: string | undefined) {
  const n = cfg("ai").contextMessages;
  if (!n || !("messages" in channel)) return [];
  const msgs = await channel.messages.fetch({ limit: n, ...(beforeId ? { before: beforeId } : {}) }).catch(() => null);
  if (!msgs) return [];
  return [...msgs.values()].reverse().map((m) => ({ author: m.member?.displayName ?? m.author.username, content: m.cleanContent }));
}

export async function command(i: ChatInputCommandInteraction) {
  if (!enabled("ai")) return i.reply({ content: "Der KI-Assistent ist ausgeschaltet.", flags: MessageFlags.Ephemeral });
  const member = (i.member as GuildMember | null) ?? null;
  const blocked = await gate(member, i.user.id);
  if (blocked) return i.reply({ content: blocked, flags: MessageFlags.Ephemeral });
  await i.deferReply();
  const question = i.options.getString("frage", true);
  const channel = i.channel;
  const text = await run({
    userId: i.user.id, tag: i.user.tag, name: member?.displayName ?? i.user.username, channelId: i.channelId, context: "frage",
    channelName: channel && "name" in channel ? channel.name ?? "" : "", serverName: i.guild?.name ?? "", question,
    history: channel ? await history(channel as Message["channel"], undefined) : [],
    onQueued: (ahead) => void i.editReply({ content: queuedNote(ahead) }).catch(() => undefined),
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
  // In Ticketkanälen antwortet die Ticket-Automatik (oder das Team) – nicht doppelt
  if (c.ticketReply && (await db.ticket.count({ where: { discordChannelId: m.channelId } }))) return false;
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
  let note: Message | null = null;
  try {
    const text = await run({
      userId: m.author.id, tag: m.author.tag, name: m.member?.displayName ?? m.author.username, channelId: m.channelId, context: "frage",
      channelName: "name" in m.channel ? m.channel.name : "", serverName: m.guild.name, question, history: await history(m.channel, m.id),
      onQueued: (ahead) => void m.reply({ content: queuedNote(ahead), allowedMentions: { repliedUser: false } }).then((r) => { note = r; }).catch(() => undefined),
    });
    const [first, ...rest] = splitMessage(text ?? "");
    let last = await m.reply({ content: first, allowedMentions: { parse: [], repliedUser: true } });
    for (const p of rest) last = await last.reply({ content: p, allowedMentions: { parse: [], repliedUser: false } });
  } finally {
    clearInterval(typing);
    void (note as Message | null)?.delete().catch(() => undefined);
  }
  return true;
}

// ───────────── Tickets: KI liest mit und antwortet dem Ersteller ─────────────

const ticketTimers = new Map<string, NodeJS.Timeout>();
const ticketBusy = new Set<string>();

/**
 * Neue Nachricht des Ticket-Erstellers (oder Ticket eröffnet). Kurz warten, falls mehrere Nachrichten
 * hintereinander kommen, dann einmal auf alles antworten.
 */
export function onTicketActivity(ticketId: string, delayMs = 4_000) {
  if (!enabled("ai") || !cfg("ai").ticketReply) return;
  clearTimeout(ticketTimers.get(ticketId));
  ticketTimers.set(ticketId, setTimeout(() => {
    ticketTimers.delete(ticketId);
    void answerTicket(ticketId).catch((e) => recordError("bot", e, "KI-Antwort im Ticket"));
  }, delayMs));
}

async function answerTicket(ticketId: string) {
  if (ticketBusy.has(ticketId)) return onTicketActivity(ticketId, 10_000); // läuft noch → danach erneut prüfen
  const c = cfg("ai");
  const t = await db.ticket.findUnique({ where: { id: ticketId }, include: { category: true } });
  if (!t?.discordChannelId || !t.creatorDiscordId) return;
  const [staffMessages, aiReplies, msgs] = await Promise.all([
    db.ticketMessage.count({ where: { ticketId, isStaff: true, source: { not: "SYSTEM" }, deletedAt: null } }),
    db.ticketMessage.count({ where: { ticketId, isAi: true } }),
    db.ticketMessage.findMany({ where: { ticketId, deletedAt: null, source: { not: "SYSTEM" } }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  if (ticketAiBlockReason({ status: t.status, assigneeId: t.assigneeId, categoryId: t.categoryId, staffMessages, aiReplies }, c)) return;
  // Letzte Nachricht stammt schon von der KI → nichts Neues zu beantworten
  if (msgs[0]?.isAi) return;

  const channel = await ctx.client!.channels.fetch(t.discordChannelId).catch(() => null) as TextChannel | null;
  if (!channel?.isSendable()) return;
  ticketBusy.add(ticketId);
  await channel.sendTyping().catch(() => undefined);
  const typing = setInterval(() => void channel.sendTyping().catch(() => undefined), 8_000);
  try {
    const ordered = msgs.reverse();
    // Neueste Nachrichten des Erstellers seit der letzten KI-Antwort = die eigentliche Frage
    const lastAi = ordered.map((m) => m.isAi).lastIndexOf(true);
    const fresh = ordered.slice(lastAi + 1).filter((m) => !m.isStaff).map((m) => m.content).join("\n");
    const question = fresh || t.description || t.subject;
    const text = await run({
      userId: t.creatorDiscordId, tag: t.creatorName, name: t.creatorName, channelId: channel.id, context: "ticket", mode: "ticket",
      serverName: channel.guild.name, channelName: channel.name, question,
      history: ordered.slice(0, lastAi + 1).map((m) => ({ author: m.isAi ? c.name : m.authorName, content: m.content })),
      extraContext: `Ticket ${ticketNo(t.number)} · Kategorie: ${t.category.label} · Betreff: ${t.subject}\nAnliegen beim Öffnen:\n${(t.description ?? "—").slice(0, 1500)}`,
    }, true);
    if (!text) return;
    // Zwischenzeitlich vom Team übernommen? Dann lieber schweigen.
    const fresh2 = await db.ticket.findUnique({ where: { id: ticketId }, select: { assigneeId: true, status: true } });
    const staffNow = await db.ticketMessage.count({ where: { ticketId, isStaff: true, source: { not: "SYSTEM" }, deletedAt: null } });
    if (!fresh2 || ticketAiBlockReason({ status: fresh2.status, assigneeId: fresh2.assigneeId, categoryId: t.categoryId, staffMessages: staffNow, aiReplies }, c)) return;

    const body = `${text}\n\n-# 🤖 Automatische Antwort der KI – ein Teammitglied meldet sich zusätzlich.`;
    for (const part of splitMessage(body)) {
      const sent = await channel.send({ content: part, allowedMentions: { parse: [] } });
      await db.ticketMessage.create({ data: {
        ticketId, source: "DISCORD", content: part.slice(0, 4000), authorName: `🤖 ${c.name}`.slice(0, 100), authorDiscordId: ctx.client!.user!.id,
        authorAvatarUrl: ctx.client!.user!.displayAvatarURL({ size: 64 }), isStaff: false, isAi: true, discordMessageId: sent.id, syncStatus: "SYNCED",
      } });
    }
  } finally {
    clearInterval(typing);
    ticketBusy.delete(ticketId);
  }
}

// ───────────── Bewerbungen: Direktnachricht an den Bewerber ─────────────

async function applicationContext(discordId: string) {
  const apps = await db.application.findMany({
    where: { applicantDiscordId: discordId }, orderBy: { submittedAt: "desc" }, take: 3,
    include: { jobPosition: { select: { name: true } } },
  });
  return apps;
}

/** Nach dem Eingang einer Bewerbung (Discord oder Webseite): persönliche DM von der KI. */
const dmSent = new Set<string>();

export async function onApplicationCreated(applicationId: string) {
  if (!enabled("ai") || !cfg("ai").applicationDm || dmSent.has(applicationId)) return;
  dmSent.add(applicationId); // Outbox-Wiederholungen nicht doppelt anschreiben
  const a = await db.application.findUnique({
    where: { id: applicationId },
    include: { jobPosition: { select: { name: true } }, answers: { orderBy: { sortOrder: "asc" }, select: { questionLabel: true, value: true } } },
  });
  if (!a?.applicantDiscordId) return;
  const user = await ctx.client!.users.fetch(a.applicantDiscordId).catch(() => null);
  if (!user) return;
  const answers = a.answers.map((x) => `- ${x.questionLabel}: ${x.value.slice(0, 400)}`).join("\n").slice(0, 2500);
  const text = await run({
    userId: user.id, tag: user.username, name: a.applicantName, channelId: "dm", context: "bewerbung", mode: "bewerbung",
    serverName: ctx.client!.guilds.cache.first()?.name ?? "Maavim Modding", channelName: "Direktnachricht",
    question: `Die Bewerbung ${applicationNo(a.number)} als „${a.jobPosition.name}“ ist gerade eingegangen. Schreib eine kurze, persönliche Eingangsbestätigung und geh auf Fragen ein, die in den Antworten gestellt wurden.`,
    extraContext: `Bewerbung ${applicationNo(a.number)} · Position: ${a.jobPosition.name} · Status: ${LABELS.applicationStatus[a.status]}\nAntworten der Person:\n${answers}`,
  }, true);
  if (!text) return;
  const footer = cfg("ai").applicationDmReplies ? "\n\n-# 🤖 KI-Assistent · Du kannst mir hier Fragen zum Ablauf stellen. Entscheidungen trifft immer das Team." : "\n\n-# 🤖 KI-Assistent · Entscheidungen trifft immer das Team.";
  for (const part of splitMessage(text + footer)) await user.send({ content: part, allowedMentions: { parse: [] } }).catch(() => undefined);
}

/** Direktnachricht an den Bot: nur für Bewerber, nur Fragen zu Ablauf und Stand. Gibt true zurück, wenn beantwortet. */
export async function onDirectMessage(m: Message): Promise<boolean> {
  if (m.inGuild() || m.author.bot) return false;
  if (!enabled("ai") || !cfg("ai").applicationDmReplies) return false;
  const question = m.content.trim();
  if (!question) return false;
  const apps = await applicationContext(m.author.id);
  if (!apps.length) return false;
  const blocked = await gate(null, m.author.id, { checkRoles: false });
  if (blocked) { await m.reply({ content: blocked, allowedMentions: { repliedUser: false } }).catch(() => undefined); return true; }
  if ("sendTyping" in m.channel) await m.channel.sendTyping().catch(() => undefined);
  const hist = await m.channel.messages.fetch({ limit: 6, before: m.id }).catch(() => null);
  const text = await run({
    userId: m.author.id, tag: m.author.username, name: m.author.globalName ?? m.author.username, channelId: m.channelId, context: "bewerbung", mode: "bewerbung",
    serverName: ctx.client!.guilds.cache.first()?.name ?? "Maavim Modding", channelName: "Direktnachricht", question,
    history: hist ? [...hist.values()].reverse().map((x) => ({ author: x.author.bot ? cfg("ai").name : x.author.username, content: x.content })) : [],
    extraContext: `Bewerbungen dieser Person (Stand aus der Datenbank, nur das gilt):\n${apps.map((a) => `- ${applicationNo(a.number)} · ${a.jobPosition.name} · Status: ${LABELS.applicationStatus[a.status]} · eingegangen ${a.submittedAt.toLocaleDateString("de-DE")}`).join("\n")}`,
  });
  for (const part of splitMessage(text ?? "")) await m.reply({ content: part, allowedMentions: { parse: [], repliedUser: false } }).catch(() => undefined);
  return true;
}
