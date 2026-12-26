import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, MessageFlags, ModalBuilder, OverwriteType, PermissionFlagsBits,
  TextInputBuilder, TextInputStyle,
  type ButtonInteraction, type ChatInputCommandInteraction, type GuildMember, type Message, type ModalSubmitInteraction, type OverwriteResolvable,
  type PartialMessage, type StringSelectMenuInteraction, type TextChannel,
} from "discord.js";
import { t as tt, intlLocale } from "@/lib/i18n";
import type { TicketStatus } from "@/generated/prisma/client";
import { db } from "@/lib/server/db";
import { recordEvent, recordError } from "@/lib/server/events";
import { notifyUsers } from "@/lib/server/notify";
import { readStoredFile } from "@/lib/server/storage";
import { copyDiscordAttachment } from "@/lib/server/discord-attachments";
import { LABELS, ticketNo } from "@/lib/format";
import {
  OPEN_STATUSES, TicketError, addTicketMessage, assignTicket, buildTranscript, createTicket, setTicketStatus,
} from "@/lib/services/tickets";
import { COLORS, appUrl, ctx, getGuild, reloadSettings, settings } from "./context";
import { isTicketStaff, linkedUser, ticketActorFor } from "./perms";
import { renderPanel } from "@/lib/bot/panel-data";
import { supportStatus } from "@/lib/support-hours";
import { DISCORD_MESSAGE_LIMIT, replyDelivery, webMessageParts } from "@/lib/bot/ticket-message";
import { createRenameLimiter, ticketChannelName } from "@/lib/bot/ticket-channel-name";

const MAX_OPEN_PER_USER = 3;
const STATUS_COLOR: Record<TicketStatus, number> = { OPEN: COLORS.brand, IN_PROGRESS: COLORS.warning, WAITING: COLORS.violet, CLOSED: COLORS.neutral, ARCHIVED: COLORS.neutral };

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20) || "user";

// ───────────── Panel ─────────────

/** Panel im Components-V2-Format (Logo, Kategorien, Hinweise, Auslastung, Banner, Auswahlmenü). */
export async function buildPanel() {
  const guild = await getGuild();
  const p = await renderPanel({ serverName: guild?.name ?? tt("unserem Server"), interactive: true });
  return {
    flags: p.flags,
    components: p.components as never,
    files: p.files.map((f) => new AttachmentBuilder(f.data, { name: f.name })),
  };
}

/** Panel veröffentlichen oder vorhandene Panel-Nachricht aktualisieren (kein Duplikat). */
export async function publishPanel(channelId?: string) {
  const s = await reloadSettings();
  const target = channelId ?? s?.panelChannelId;
  if (!target) throw new Error(tt("Kein Panel-Kanal konfiguriert"));
  const channel = await ctx.client!.channels.fetch(target);
  if (!channel?.isSendable() || channel.type !== ChannelType.GuildText) throw new Error(tt("Panel-Kanal ist kein Textkanal oder nicht erreichbar"));
  const payload = await buildPanel();
  if (s?.panelMessageId && s.panelChannelId === target) {
    const existing = await channel.messages.fetch(s.panelMessageId).catch(() => null);
    if (existing) {
      // Ältere Panels (Embed-Format) können nicht auf Components V2 umgestellt werden → neu senden
      if (existing.flags.has(MessageFlags.IsComponentsV2)) {
        await existing.edit({ components: payload.components, files: payload.files, attachments: [] });
        await db.discordSettings.update({ where: { id: "default" }, data: { panelUpdatedAt: new Date() } });
        return existing.id;
      }
      await existing.delete().catch(() => undefined);
    }
  }
  const msg = await channel.send(payload);
  await db.discordSettings.update({ where: { id: "default" }, data: { panelChannelId: target, panelMessageId: msg.id, panelUpdatedAt: new Date() } });
  await reloadSettings();
  return msg.id;
}

let panelTimer: NodeJS.Timeout | null = null;
/** Auslastung im Panel aktualisieren – gebündelt, damit viele Ticket-Änderungen nur ein Edit auslösen. */
/** Panel neu zeichnen, sobald die Supportzeit beginnt oder endet (Prüfung jede Minute). */
let lastSupportOpen: boolean | null = null;
export async function checkSupportTransition() {
  const sup = await currentSupport();
  const open = sup ? sup.open : null;
  if (lastSupportOpen !== null && open !== lastSupportOpen) schedulePanelRefresh(0);
  lastSupportOpen = open;
}

export function schedulePanelRefresh(delayMs = 15_000) {
  if (!ctx.settings?.panelMessageId || panelTimer) return;
  panelTimer = setTimeout(() => {
    panelTimer = null;
    void publishPanel().catch((e) => recordError("bot", e, "Ticket-Panel aktualisieren"));
  }, delayMs);
}

// ───────────── Ticket erstellen ─────────────

export function ticketModal(categoryId: string, label: string) {
  return new ModalBuilder()
    .setCustomId(`ticket:modal:${categoryId}`)
    .setTitle(`Ticket: ${label}`.slice(0, 45))
    .addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("subject").setLabel(tt("Betreff")).setStyle(TextInputStyle.Short).setMinLength(3).setMaxLength(100).setRequired(true)),
      new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("description").setLabel(tt("Beschreibe dein Anliegen")).setStyle(TextInputStyle.Paragraph).setMaxLength(1500).setRequired(true)),
    );
}

/** Aktueller Supportzeiten-Status – frisch aus der Datenbank, damit Änderungen im Dashboard sofort gelten. */
async function currentSupport() {
  const s = await db.discordSettings.findUnique({ where: { id: "default" }, select: { supportHoursEnabled: true, supportHours: true, supportOutsideMode: true, supportOutsideText: true } });
  return s ? supportStatus(s) : null;
}

function outsideNotice(sup: NonNullable<Awaited<ReturnType<typeof currentSupport>>>) {
  return [`🕒 ${sup.text || tt("Wir sind gerade außerhalb unserer Supportzeiten.")}`, sup.next ? tt("Wir sind wieder {0} für dich da.", sup.next) : ""].filter(Boolean).join("\n");
}

export async function onCategorySelected(i: StringSelectMenuInteraction) {
  const cat = await db.ticketCategory.findUnique({ where: { id: i.values[0] } });
  if (!cat?.active) return i.reply({ content: tt("Diese Kategorie ist nicht mehr verfügbar."), ephemeral: true });
  const sup = await currentSupport();
  if (sup && !sup.open && sup.mode === "block") {
    if (i.message.id === settings().panelMessageId) schedulePanelRefresh(1_000);
    return i.reply({ content: tt("{0}\n\nAußerhalb der Supportzeiten können keine neuen Tickets eröffnet werden.", outsideNotice(sup)), ephemeral: true });
  }
  if (cat.blockWhenFull && cat.maxOpen > 0) {
    const open = await db.ticket.count({ where: { categoryId: cat.id, status: { in: OPEN_STATUSES } } });
    if (open >= cat.maxOpen) {
      if (i.message.id === settings().panelMessageId) schedulePanelRefresh(1_000);
      return i.reply({ content: tt("Die Kategorie **{0}** ist gerade voll ausgelastet ({1}/{2}). Bitte versuche es später erneut.", cat.label, open, cat.maxOpen), ephemeral: true });
    }
  }
  await i.showModal(ticketModal(cat.id, cat.label));
  // Auswahl im Panel zurücksetzen, damit dieselbe Kategorie erneut gewählt werden kann
  if (i.message.id === settings().panelMessageId) schedulePanelRefresh(1_000);
}

export async function onTicketModal(i: ModalSubmitInteraction, categoryId: string) {
  await i.deferReply({ ephemeral: true });
  const open = await db.ticket.count({ where: { creatorDiscordId: i.user.id, status: { in: OPEN_STATUSES } } });
  if (open >= MAX_OPEN_PER_USER) return i.editReply(tt("Du hast bereits {0} offene Tickets. Bitte warte, bis eines davon bearbeitet wurde.", open));
  try {
    const ticket = await createTicket({
      categoryId, subject: i.fields.getTextInputValue("subject"), description: i.fields.getTextInputValue("description"),
      creatorDiscordId: i.user.id, creatorName: i.user.globalName ?? i.user.username, creatorUserId: (await linkedUser(i.user.id))?.id ?? null,
      source: "DISCORD", actor: await ticketActorFor(i),
    });
    const channel = await ensureTicketChannel(ticket.id);
    schedulePanelRefresh();
    const sup = await currentSupport();
    const notice = sup && !sup.open ? outsideNotice(sup) : "";
    if (notice && channel) await channel.send({ embeds: [new EmbedBuilder().setColor(COLORS.warning).setDescription(notice)] }).catch(() => undefined);
    return i.editReply([channel ? tt("Dein Ticket {0} wurde erstellt: <#{1}>", ticketNo(ticket.number), channel.id) : tt("Dein Ticket {0} wurde gespeichert, der Kanal konnte aber nicht erstellt werden. Das Team wurde informiert.", ticketNo(ticket.number)), notice].filter(Boolean).join("\n\n"));
  } catch (e) {
    if (e instanceof TicketError) return i.editReply(e.message);
    throw e;
  }
}

/** Erstellt den privaten Ticketkanal – idempotent (existiert er bereits, wird er zurückgegeben). */
export async function ensureTicketChannel(ticketId: string): Promise<TextChannel | null> {
  const t = await db.ticket.findUnique({ where: { id: ticketId }, include: { category: true } });
  if (!t) return null;
  const guild = await getGuild();
  if (!guild) throw new Error(tt("Discord-Server nicht erreichbar (Server-ID prüfen)"));
  if (t.discordChannelId) {
    const existing = await guild.channels.fetch(t.discordChannelId).catch(() => null);
    if (existing?.type === ChannelType.GuildText) return existing;
  }
  const s = settings();
  const parent = t.category.discordCategoryId ?? s.ticketCategoryId ?? undefined;
  const staffRoles = [...new Set([...s.supportRoleIds, ...t.category.supportRoleIds])];
  const allow = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks];
  const overwrites: OverwriteResolvable[] = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel], type: OverwriteType.Role },
    { id: ctx.client!.user!.id, allow: [...allow, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageMessages], type: OverwriteType.Member },
    ...staffRoles.filter((r) => guild.roles.cache.has(r)).map((r) => ({ id: r, allow, type: OverwriteType.Role })),
    ...[t.creatorDiscordId, ...t.extraDiscordIds].filter((x): x is string => !!x).map((id) => ({ id, allow, type: OverwriteType.Member })),
    // Eskalation: zusätzliche Rollen mit Zugriff
    ...(t.extraRoleIds as string[]).filter((r) => guild.roles.cache.has(r) && !staffRoles.includes(r)).map((r) => ({ id: r, allow, type: OverwriteType.Role })),
  ];
  const channel = await guild.channels.create({
    name: ticketChannelName(`ticket-${String(t.number).padStart(4, "0")}-${slug(t.creatorName)}`, t.status),
    type: ChannelType.GuildText,
    parent,
    topic: `${ticketNo(t.number)} · ${t.category.label} · ${t.subject}`.slice(0, 1024),
    permissionOverwrites: overwrites,
    reason: `QwickDesk Ticket ${ticketNo(t.number)}`,
  });
  await db.ticket.update({ where: { id: t.id }, data: { discordChannelId: channel.id } });
  schedulePanelRefresh();

  const embed = new EmbedBuilder()
    .setTitle(`${t.category.emoji ?? "🎫"} Ticket ${ticketNo(t.number)} – ${t.subject}`.slice(0, 256))
    .setDescription(tt("{0}danke für dein Ticket! Das Team meldet sich hier so schnell wie möglich.\n\n**Anliegen**\n{1}", t.creatorDiscordId ? `<@${t.creatorDiscordId}>, ` : "", (t.description ?? "—").slice(0, 3500)))
    .addFields({ name: tt("Kategorie"), value: t.category.label, inline: true }, { name: tt("Priorität"), value: LABELS.priority[t.priority], inline: true })
    .setColor(COLORS.brand)
    .setFooter({ text: tt("Nachrichten in diesem Kanal werden mit dem Team-Dashboard synchronisiert.") });
  await channel.send({
    content: [t.creatorDiscordId && `<@${t.creatorDiscordId}>`, ...staffRoles.slice(0, 3).map((r) => `<@&${r}>`)].filter(Boolean).join(" ") || undefined,
    embeds: [embed],
    components: [ticketButtons(t.id)],
    allowedMentions: { users: t.creatorDiscordId ? [t.creatorDiscordId] : [], roles: staffRoles.slice(0, 3) },
  });
  return channel;
}

function ticketButtons(ticketId: string, closed = false) {
  return closed
    ? new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`ticket:reopen:${ticketId}`).setLabel(tt("Wieder öffnen")).setStyle(ButtonStyle.Secondary).setEmoji("🔓"),
        new ButtonBuilder().setCustomId(`ticket:transcript:${ticketId}`).setLabel("Transcript").setStyle(ButtonStyle.Secondary).setEmoji("📄"),
      )
    : new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId(`ticket:claim:${ticketId}`).setLabel(tt("Übernehmen")).setStyle(ButtonStyle.Primary).setEmoji("✋"),
        new ButtonBuilder().setCustomId(`ticket:close:${ticketId}`).setLabel(tt("Schließen")).setStyle(ButtonStyle.Danger).setEmoji("🔒"),
        new ButtonBuilder().setCustomId(`ticket:transcript:${ticketId}`).setLabel("Transcript").setStyle(ButtonStyle.Secondary).setEmoji("📄"),
      );
}

// ───────────── Aktionen aus Discord ─────────────

async function ticketForChannel(channelId: string) {
  return db.ticket.findUnique({ where: { discordChannelId: channelId }, include: { category: true } });
}

async function loadForAction(i: ButtonInteraction | ChatInputCommandInteraction, ticketId?: string) {
  const t = ticketId ? await db.ticket.findUnique({ where: { id: ticketId }, include: { category: true } }) : await ticketForChannel(i.channelId);
  if (!t) {
    await i.reply({ content: tt("Dieser Befehl funktioniert nur in einem Ticketkanal."), ephemeral: true });
    return null;
  }
  return t;
}

export async function claim(i: ButtonInteraction | ChatInputCommandInteraction, ticketId?: string) {
  const t = await loadForAction(i, ticketId);
  if (!t) return;
  const member = i.member as GuildMember;
  if (!(await isTicketStaff(member, t.category.supportRoleIds))) return i.reply({ content: tt("Nur Support-Mitarbeiter können Tickets übernehmen."), ephemeral: true });
  const linked = await linkedUser(i.user.id);
  if (!linked) return i.reply({ content: tt("Verknüpfe zuerst dein Discord-Konto im Team-Dashboard-Profil, damit die Übernahme zugeordnet werden kann."), ephemeral: true });
  if (t.assigneeId === linked.id) return i.reply({ content: tt("Du bearbeitest dieses Ticket bereits."), ephemeral: true });
  await assignTicket({ ticketId: t.id, assigneeId: linked.id, actor: { id: linked.id, label: linked.username }, source: "DISCORD" });
  await i.reply({ embeds: [new EmbedBuilder().setDescription(tt("✋ **{0}** hat das Ticket übernommen.", linked.username)).setColor(COLORS.warning)] });
}

export async function askClose(i: ButtonInteraction, ticketId: string) {
  const t = await loadForAction(i, ticketId);
  if (!t) return;
  if (!(await canClose(i.member as GuildMember, t))) return i.reply({ content: tt(NO_CLOSE), ephemeral: true });
  await i.showModal(
    new ModalBuilder().setCustomId(`ticket:closemodal:${t.id}`).setTitle(tt("{0} schließen", ticketNo(t.number))).addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("reason").setLabel(tt("Grund (optional)")).setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(300)),
    ),
  );
}

/** close = Ticket schließen (Ersteller nur, wenn erlaubt) · view = Transcript ansehen (Ersteller immer) */
async function canClose(member: GuildMember, t: { creatorDiscordId: string | null; category: { supportRoleIds: string[] } }, purpose: "close" | "view" = "close") {
  if (await isTicketStaff(member, t.category.supportRoleIds)) return true;
  if (member.id !== t.creatorDiscordId) return false;
  if (purpose === "view") return true;
  const s = await db.discordSettings.findUnique({ where: { id: "default" }, select: { ticketCreatorCanClose: true } });
  return s?.ticketCreatorCanClose ?? true;
}
const NO_CLOSE = "Dieses Ticket kann nur vom Team geschlossen werden. Schreib uns einfach, wenn sich dein Anliegen erledigt hat.";

export async function close(i: ModalSubmitInteraction | ChatInputCommandInteraction, ticketId: string | undefined, reason: string | null) {
  const t = ticketId ? await db.ticket.findUnique({ where: { id: ticketId }, include: { category: true } }) : await ticketForChannel(i.channelId!);
  if (!t) return i.reply({ content: tt("Dieser Befehl funktioniert nur in einem Ticketkanal."), ephemeral: true });
  if (!(await canClose(i.member as GuildMember, t))) return i.reply({ content: tt(NO_CLOSE), ephemeral: true });
  if (t.status === "CLOSED" || t.status === "ARCHIVED") return i.reply({ content: tt("Das Ticket ist bereits geschlossen."), ephemeral: true });
  await i.deferReply();
  const actor = await ticketActorFor(i);
  await setTicketStatus({ ticketId: t.id, status: "CLOSED", actor, source: "DISCORD", reason });
  await i.editReply({ embeds: [new EmbedBuilder().setDescription(tt("🔒 Ticket geschlossen von **{0}**{1}", actor.label, reason ? `\n> ${reason}` : "")).setColor(COLORS.neutral)] });
  await applyStatusInDiscord(t.id, "CLOSED", actor.label, reason, { announce: false });
}

export async function reopen(i: ButtonInteraction, ticketId: string) {
  const t = await loadForAction(i, ticketId);
  if (!t) return;
  if (!(await isTicketStaff(i.member as GuildMember, t.category.supportRoleIds))) return i.reply({ content: tt("Nur Support-Mitarbeiter können Tickets wieder öffnen."), ephemeral: true });
  const linked = await linkedUser(i.user.id);
  if (!linked || !(linked.owner || linked.perms.has("tickets.close"))) return i.reply({ content: tt("Dafür benötigst du die Berechtigung „Tickets schließen“ im Team-Dashboard."), ephemeral: true });
  await i.deferReply();
  await setTicketStatus({ ticketId: t.id, status: "OPEN", actor: { id: linked.id, label: linked.username }, source: "DISCORD" });
  await i.editReply({ embeds: [new EmbedBuilder().setDescription(tt("🔓 Ticket wieder geöffnet von **{0}**", linked.username)).setColor(COLORS.brand)] });
  await applyStatusInDiscord(t.id, "OPEN", linked.username, null, { announce: false });
}

export async function participant(i: ChatInputCommandInteraction, mode: "add" | "remove") {
  const t = await loadForAction(i);
  if (!t) return;
  if (!(await isTicketStaff(i.member as GuildMember, t.category.supportRoleIds))) return i.reply({ content: tt("Nur Support-Mitarbeiter können Teilnehmer verwalten."), ephemeral: true });
  const user = i.options.getUser("user", true);
  if (user.bot) return i.reply({ content: tt("Bots können nicht hinzugefügt werden."), ephemeral: true });
  const ids = new Set(t.extraDiscordIds);
  if (mode === "add") ids.add(user.id);
  else ids.delete(user.id);
  await db.ticket.update({ where: { id: t.id }, data: { extraDiscordIds: [...ids] } });
  await setMemberAccess(t.discordChannelId!, user.id, mode === "add");
  const actor = await ticketActorFor(i);
  await db.ticketMessage.create({ data: { ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, content: `${user.globalName ?? user.username} ${mode === "add" ? tt("hinzugefügt") : "entfernt"} (${actor.label})` } });
  await recordEvent({ type: mode === "add" ? "ticket_user_added" : "ticket_user_removed", category: "tickets", module: "Tickets", actor, source: "DISCORD", report: false, summary: tt("{0}: Teilnehmer {1}", ticketNo(t.number), mode === "add" ? tt("hinzugefügt") : "entfernt"), audit: { action: mode, entityType: "Ticket", entityId: t.id } });
  await i.reply({ content: mode === "add" ? tt("<@{0}> wurde zum Ticket hinzugefügt.", user.id) : tt("<@{0}> wurde aus dem Ticket entfernt.", user.id), allowedMentions: { users: [user.id] } });
}

export async function transcriptCommand(i: ButtonInteraction | ChatInputCommandInteraction, ticketId?: string) {
  const t = await loadForAction(i, ticketId);
  if (!t) return;
  if (!(await canClose(i.member as GuildMember, t, "view"))) return i.reply({ content: tt("Keine Berechtigung."), ephemeral: true });
  const { html, filename } = await buildTranscript(t.id);
  await i.reply({ content: tt("📄 Transcript für {0}", ticketNo(t.number)), files: [new AttachmentBuilder(Buffer.from(html, "utf8"), { name: filename })], ephemeral: true });
}

async function setMemberAccess(channelId: string, userId: string, allow: boolean) {
  const ch = await ctx.client!.channels.fetch(channelId).catch(() => null);
  if (ch?.type !== ChannelType.GuildText) return;
  if (allow) await ch.permissionOverwrites.edit(userId, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true }, { type: OverwriteType.Member });
  else await ch.permissionOverwrites.delete(userId).catch(() => undefined);
}

// ───────────── Status in Discord umsetzen (für Web- und Discord-Änderungen) ─────────────

export async function applyStatusInDiscord(ticketId: string, status: TicketStatus, actorLabel: string, reason: string | null, opts = { announce: true }) {
  schedulePanelRefresh();
  const t = await db.ticket.findUnique({ where: { id: ticketId }, include: { category: true } });
  if (!t?.discordChannelId) return;
  const ch = await ctx.client!.channels.fetch(t.discordChannelId).catch(() => null);
  if (ch?.type !== ChannelType.GuildText) return;
  const members = [t.creatorDiscordId, ...t.extraDiscordIds].filter((x): x is string => !!x);

  if (opts.announce) {
    const text = status === "CLOSED" ? tt("🔒 Ticket geschlossen von **{0}** (Dashboard){1}", actorLabel, reason ? `\n> ${reason}` : "")
      : status === "ARCHIVED" ? tt("🗄️ Ticket archiviert von **{0}**", actorLabel)
        : `Status: **${LABELS.ticketStatus[status]}** (${actorLabel})`;
    await ch.send({ embeds: [new EmbedBuilder().setDescription(text).setColor(STATUS_COLOR[status])] });
  }

  if (status === "CLOSED") {
    for (const id of members) await ch.permissionOverwrites.edit(id, { SendMessages: false }, { type: OverwriteType.Member }).catch(() => undefined);
    await syncTicketChannelName(t.id);
    const auto = (await db.discordSettings.findUnique({ where: { id: "default" }, select: { ticketAutoArchiveMinutes: true } }))?.ticketAutoArchiveMinutes ?? 0;
    await ch.send({
      ...(auto > 0 ? { embeds: [new EmbedBuilder().setColor(COLORS.neutral).setDescription(tt("🗄️ Dieses Ticket wird in **{0}** automatisch archiviert und der Kanal gelöscht. Mit „Wieder öffnen“ lässt sich das verhindern.", auto === 1 ? "1 Minute" : tt("{0} Minuten", auto)))] } : {}),
      components: [ticketButtons(t.id, true)],
    });
    await postTranscript(t.id, tt("Geschlossen von {0}{1}", actorLabel, reason ? ` – ${reason}` : ""));
  } else if (status === "ARCHIVED") {
    await postTranscript(t.id, tt("Archiviert von {0}", actorLabel));
    await ch.delete(tt("Ticket {0} archiviert", ticketNo(t.number))).catch(() => undefined);
    await db.ticket.update({ where: { id: t.id }, data: { discordChannelId: null } });
  } else if (OPEN_STATUSES.includes(status) && ch.name.includes("closed-")) {
    for (const id of members) await ch.permissionOverwrites.edit(id, { SendMessages: true }, { type: OverwriteType.Member }).catch(() => undefined);
    await syncTicketChannelName(t.id);
    await ch.send({ components: [ticketButtons(t.id)] });
  } else {
    await syncTicketChannelName(t.id);
  }
}

// ───────────── Status im Kanalnamen ─────────────

const renameLimiter = createRenameLimiter();

/** Kanalnamen an den Ticketstatus anpassen (🟢/🟡/🔵/🔴). Discord erlaubt 2 Umbenennungen pro 10 Min. – sonst holt das der minütliche Abgleich nach. */
export async function syncTicketChannelName(ticketId: string) {
  const t = await db.ticket.findUnique({ where: { id: ticketId }, select: { status: true, discordChannelId: true } });
  if (!t?.discordChannelId || t.status === "ARCHIVED") return;
  const ch = await ctx.client!.channels.fetch(t.discordChannelId).catch(() => null);
  if (ch?.type !== ChannelType.GuildText) return;
  const want = ticketChannelName(ch.name, t.status);
  if (ch.name === want || !renameLimiter.tryTake(ch.id)) return;
  await ch.setName(want, tt("Ticketstatus")).catch((e) => recordError("bot", e, "Ticketkanal umbenennen"));
}

/** Sicherheitsnetz: alle Ticketkanäle mit Status abgleichen (auch Änderungen ohne Bot-Beteiligung). */
export async function syncAllTicketChannelNames() {
  const open = await db.ticket.findMany({ where: { discordChannelId: { not: null }, status: { not: "ARCHIVED" } }, select: { id: true } });
  for (const t of open) await syncTicketChannelName(t.id);
}

/** Transcript in den Transcript-Kanal posten und – wenn möglich – dem Ersteller per DM senden. Nie doppelt pro Schließvorgang. */
export async function postTranscript(ticketId: string, note: string) {
  const s = settings();
  const { html, filename, ticket } = await buildTranscript(ticketId);
  const file = () => new AttachmentBuilder(Buffer.from(html, "utf8"), { name: filename });
  const target = s.transcriptChannelId ?? s.ticketLogChannelId;
  if (target) {
    const ch = await ctx.client!.channels.fetch(target).catch(() => null);
    if (ch?.isSendable()) {
      await ch.send({
        embeds: [new EmbedBuilder().setTitle(`📄 Transcript ${ticketNo(ticket.number)}`).setDescription(`${ticket.subject}\n${note}`.slice(0, 4000)).addFields({ name: tt("Ersteller"), value: ticket.creatorName, inline: true }, { name: tt("Kategorie"), value: ticket.category.label, inline: true }).setColor(COLORS.neutral).setTimestamp()],
        files: [file()],
      });
    }
  }
  if (ticket.creatorDiscordId) {
    const user = await ctx.client!.users.fetch(ticket.creatorDiscordId).catch(() => null);
    await user?.send({ content: tt("Dein Ticket {0} („{1}“) wurde geschlossen. Hier ist der Verlauf:", ticketNo(ticket.number), ticket.subject), files: [file()] }).catch(() => undefined);
  }
}

// ───────────── Nachrichten-Synchronisation ─────────────

/** Discord → Datenbank. Eigene Bot-Nachrichten werden ignoriert (keine Schleifen), Duplikate über discordMessageId verhindert. */
export async function onMessage(message: Message) {
  if (!message.inGuild() || message.author.bot || message.webhookId || message.system) return;
  const t = await ticketForChannel(message.channelId);
  if (!t || t.status === "ARCHIVED") return;
  if (!message.content && message.attachments.size === 0) return;
  const staff = message.author.id !== t.creatorDiscordId && (await isTicketStaff(message.member, t.category.supportRoleIds));
  const linked = await linkedUser(message.author.id);
  const refId = message.reference?.messageId;
  const parent = refId ? await db.ticketMessage.findUnique({ where: { discordMessageId: refId }, select: { id: true, ticketId: true } }) : null;
  await addTicketMessage({
    ticketId: t.id, content: message.content || tt("(Anhang)"), source: "DISCORD", isStaff: staff, discordMessageId: message.id,
    replyToId: parent?.ticketId === t.id ? parent.id : null,
    // Team: nur Benutzername (nie Server-Nickname/Klarname); Ersteller wie in Discord angezeigt
    authorName: staff ? (linked?.username ?? message.author.username) : (message.member?.displayName ?? message.author.globalName ?? message.author.username),
    authorDiscordId: message.author.id,
    authorUserId: linked?.id ?? null, authorAvatarUrl: message.author.displayAvatarURL({ size: 64 }),
    externalAttachments: await Promise.all([...message.attachments.values()].slice(0, 10).map(async (a) => {
      const mimeType = (a.contentType ?? "application/octet-stream").split(";")[0].trim().toLowerCase();
      const local = await copyDiscordAttachment({ url: a.url, filename: a.name, mimeType, size: a.size });
      return { filename: a.name, url: a.url, size: a.size, mimeType: local?.mimeType ?? mimeType, storagePath: local?.storagePath ?? null };
    })),
  });
  await syncTicketChannelName(t.id);
}

export async function onMessageUpdate(message: Message | PartialMessage) {
  if (!message.id) return;
  const m = await db.ticketMessage.findUnique({ where: { discordMessageId: message.id } });
  if (!m || m.source !== "DISCORD") return;
  const full = message.partial ? await message.fetch().catch(() => null) : message;
  if (!full?.content || full.content === m.content) return;
  await db.ticketMessage.update({ where: { id: m.id }, data: { content: full.content.slice(0, 4000), editedAt: new Date() } });
}

export async function onMessageDelete(messageId: string) {
  await db.ticketMessage.updateMany({ where: { discordMessageId: messageId, source: "DISCORD", deletedAt: null }, data: { deletedAt: new Date() } });
}

export async function onChannelDelete(channelId: string) {
  const t = await db.ticket.findUnique({ where: { discordChannelId: channelId } });
  if (!t) return;
  await db.ticket.update({ where: { id: t.id }, data: { discordChannelId: null } });
  if (OPEN_STATUSES.includes(t.status)) {
    await setTicketStatus({ ticketId: t.id, status: "CLOSED", actor: { id: null, label: "Discord" }, source: "DISCORD", reason: tt("Ticketkanal wurde in Discord gelöscht") });
  }
}

/** Datenbank → Discord: Web-Antwort im Ticketkanal posten. */
export async function deliverWebMessage(messageId: string) {
  const m = await db.ticketMessage.findUnique({
    where: { id: messageId },
    include: { ticket: true, attachments: true, authorUser: { select: { username: true } }, replyTo: { select: { source: true, authorDiscordId: true, discordMessageId: true, deletedAt: true } } },
  });
  if (!m || m.syncStatus === "SYNCED" || m.discordMessageId) return tt("bereits synchronisiert");
  if (!m.ticket.discordChannelId) {
    await db.ticketMessage.update({ where: { id: m.id }, data: { syncStatus: "NOT_REQUIRED" } });
    return tt("kein Kanal");
  }
  const ch = await ctx.client!.channels.fetch(m.ticket.discordChannelId).catch(() => null);
  if (!ch?.isSendable()) throw new Error(tt("Ticketkanal nicht erreichbar"));
  const files: AttachmentBuilder[] = [];
  for (const a of m.attachments) {
    if (a.storagePath) files.push(new AttachmentBuilder(await readStoredFile(a.storagePath), { name: a.filename }));
  }
  // Normale Nachricht statt Einbettung; Erwähnungen aus dem Dashboard-Text pingen niemanden –
  // nur bei einer Antwort wird der Autor der Originalnachricht gezielt gepingt (Discord-Reply).
  const parent = m.replyTo && !m.replyTo.deletedAt ? m.replyTo : null;
  const r = replyDelivery(parent, ctx.client!.user?.id);
  const parts = webMessageParts(m.isStaff && m.authorUser ? m.authorUser.username : m.authorName, m.isStaff, m.content, DISCORD_MESSAGE_LIMIT - r.prefix.length);
  let sent: { id: string } | null = null;
  for (let i = 0; i < parts.length; i++) {
    const first = i === 0;
    const msg = await ch.send({
      content: first ? r.prefix + parts[i] : parts[i], files: i === parts.length - 1 ? files : [],
      ...(first && r.reply ? { reply: r.reply } : {}),
      allowedMentions: first ? r.allowedMentions : { parse: [] },
    });
    sent ??= msg;
  }
  await db.ticketMessage.update({ where: { id: m.id }, data: { discordMessageId: sent!.id, syncStatus: "SYNCED", syncError: null } });
  await syncTicketChannelName(m.ticketId);
  return "gesendet";
}

export async function markSyncFailed(messageId: string, error: string) {
  await db.ticketMessage.update({ where: { id: messageId }, data: { syncStatus: "FAILED", syncError: error.slice(0, 300) } }).catch(() => undefined);
}

export async function announceAssignment(ticketId: string, assignee: string, claim: boolean) {
  const t = await db.ticket.findUnique({ where: { id: ticketId } });
  if (!t?.discordChannelId) return;
  const ch = await ctx.client!.channels.fetch(t.discordChannelId).catch(() => null);
  if (!ch?.isSendable()) return;
  await ch.send({ embeds: [new EmbedBuilder().setDescription(claim ? tt("✋ **{0}** hat das Ticket übernommen.", assignee) : tt("👤 Ticket zugewiesen an **{0}**", assignee)).setColor(COLORS.warning)] });
}

export async function updateParticipant(ticketId: string, discordId: string, mode: "add" | "remove") {
  const t = await db.ticket.findUnique({ where: { id: ticketId } });
  if (t?.discordChannelId) await setMemberAccess(t.discordChannelId, discordId, mode === "add");
}

export async function postTranscriptRequest(ticketId: string, requestedBy: string) {
  await postTranscript(ticketId, tt("Angefordert von {0} (Dashboard)", requestedBy));
}

export async function deleteChannel(channelId: string) {
  const ch = await ctx.client!.channels.fetch(channelId).catch(() => null);
  if (ch && "delete" in ch) await ch.delete(tt("Ticket im Dashboard gelöscht")).catch((e) => recordError("bot", e, "Ticketkanal löschen"));
}

export const ticketLink = (number: number) => `${appUrl()}/tickets/${number}`;

// ───────────── Termin-Ping im Ticket (am Termintag, vom Worker angestoßen) ─────────────

export async function pingTicketEvent(p: { ticketId: string; title: string; start: string; allDay: boolean }) {
  const t = await db.ticket.findUnique({ where: { id: p.ticketId }, include: { assignee: { select: { discordId: true, username: true } } } });
  if (!t?.discordChannelId || t.status === "CLOSED" || t.status === "ARCHIVED") return tt("übersprungen (kein offenes Ticket)");
  const ch = await ctx.client!.channels.fetch(t.discordChannelId).catch(() => null);
  if (ch?.type !== ChannelType.GuildText) return tt("übersprungen (kein Kanal)");
  const users = [...new Set([t.creatorDiscordId, t.assignee?.discordId].filter((x): x is string => !!x))];
  const when = new Date(p.start);
  const time = p.allDay ? tt("heute (ganztägig)") : tt("heute um **{0} Uhr**", when.toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }));
  await ch.send({
    content: users.map((u) => `<@${u}>`).join(" ") || undefined,
    embeds: [new EmbedBuilder().setColor(COLORS.brand).setTitle(tt("📅 Termin heute")).setDescription(`**${p.title}**\n${time}${t.assignee ? tt("\nBearbeiter: **{0}**", t.assignee.username) : ""}`)],
    allowedMentions: { users },
  });
  return `gepingt: ${users.length}`;
}

// ───────────── Terminanfrage im Ticket (Annehmen / Ablehnen / Vielleicht) ─────────────

const RSVP = {
  ACCEPTED: { get label() { return tt("Annehmen"); }, emoji: "✅", get text() { return tt("✅ Angenommen"); }, color: COLORS.success },
  DECLINED: { get label() { return tt("Ablehnen"); }, emoji: "❌", get text() { return tt("❌ Abgelehnt"); }, color: COLORS.danger },
  MAYBE: { get label() { return tt("Vielleicht"); }, emoji: "🤔", get text() { return tt("🤔 Vielleicht"); }, color: COLORS.warning },
} as const;
type RsvpKey = keyof typeof RSVP;

function whenText(start: Date, end: Date, allDay: boolean) {
  const day = start.toLocaleDateString(intlLocale(), { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
  if (allDay) return tt("{0} (ganztägig)", day);
  const t = (d: Date) => d.toLocaleTimeString(intlLocale(), { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
  return tt("{0}, {1}–{2} Uhr", day, t(start), t(end));
}

function rsvpMessage(ev: { id: string; title: string; startAt: Date; endAt: Date; allDay: boolean; location: string | null; description: string | null; ticketRsvp: string | null }, creatorId: string, assignee: string | null) {
  const answered = ev.ticketRsvp && ev.ticketRsvp in RSVP ? RSVP[ev.ticketRsvp as RsvpKey] : null;
  const embed = new EmbedBuilder()
    .setColor(answered?.color ?? COLORS.brand)
    .setTitle(tt("📅 Terminanfrage: {0}", ev.title).slice(0, 256))
    .setDescription(tt("<@{0}>, passt dir dieser Termin?\n\n🗓️ **{1}**{2}{3}", creatorId, whenText(ev.startAt, ev.endAt, ev.allDay), ev.location ? `\n📍 ${ev.location}` : "", ev.description ? `\n\n${ev.description.slice(0, 600)}` : ""))
    .addFields({ name: tt("Deine Antwort"), value: answered ? answered.text : tt("⏳ Noch offen – bitte wähle unten aus."), inline: true }, ...(assignee ? [{ name: tt("Bearbeiter"), value: assignee, inline: true }] : []))
    .setFooter({ text: tt("Du kannst deine Antwort jederzeit ändern.") });
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    (Object.keys(RSVP) as RsvpKey[]).map((k) =>
      new ButtonBuilder().setCustomId(`ticket:rsvp:${ev.id}:${k}`).setLabel(RSVP[k].label).setEmoji(RSVP[k].emoji)
        .setStyle(ev.ticketRsvp === k ? (k === "ACCEPTED" ? ButtonStyle.Success : k === "DECLINED" ? ButtonStyle.Danger : ButtonStyle.Primary) : ButtonStyle.Secondary),
    ),
  );
  return { embeds: [embed], components: [row] };
}

/** Vom Dashboard angestoßen: Anfrage posten (ältere Anfrage zum selben Termin wird als „ersetzt“ markiert) */
export async function requestEventRsvp(eventId: string) {
  const ev = await db.calendarEvent.findUnique({ where: { id: eventId }, include: { ticket: { include: { assignee: { select: { username: true } } } } } });
  const t = ev?.ticket;
  if (!ev || !t?.discordChannelId || !t.creatorDiscordId) return tt("übersprungen (kein Ticketkanal)");
  if (t.status === "CLOSED" || t.status === "ARCHIVED") return tt("übersprungen (Ticket geschlossen)");
  const ch = await ctx.client!.channels.fetch(t.discordChannelId).catch(() => null);
  if (ch?.type !== ChannelType.GuildText) return tt("übersprungen (kein Kanal)");
  if (ev.ticketRsvpMessageId) {
    const old = await ch.messages.fetch(ev.ticketRsvpMessageId).catch(() => null);
    await old?.edit({ embeds: [new EmbedBuilder().setColor(COLORS.neutral).setDescription(tt("~~📅 Terminanfrage: {0}~~\nDieser Termin wurde geändert – bitte die neue Anfrage unten beantworten.", ev.title))], components: [] }).catch(() => undefined);
  }
  const msg = await ch.send({ content: `<@${t.creatorDiscordId}>`, ...rsvpMessage(ev, t.creatorDiscordId, t.assignee?.username ?? null), allowedMentions: { users: [t.creatorDiscordId] } });
  await db.calendarEvent.update({ where: { id: ev.id }, data: { ticketRsvpMessageId: msg.id } });
  await db.ticketMessage.create({ data: { ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, syncStatus: "NOT_REQUIRED", content: tt("Terminanfrage gesendet: {0} ({1})", ev.title, whenText(ev.startAt, ev.endAt, ev.allDay)) } });
  return tt("Anfrage gesendet");
}

/** Knopf „Annehmen / Ablehnen / Vielleicht“ – nur der Ticket-Ersteller darf antworten */
export async function onRsvp(i: ButtonInteraction, eventId: string, answer: string) {
  if (!(answer in RSVP)) return i.reply({ content: tt("Unbekannte Antwort."), flags: MessageFlags.Ephemeral });
  const ev = await db.calendarEvent.findUnique({ where: { id: eventId }, include: { ticket: { include: { assignee: { select: { username: true } } } } } });
  const t = ev?.ticket;
  if (!ev || !t?.creatorDiscordId) return i.reply({ content: tt("Dieser Termin existiert nicht mehr."), flags: MessageFlags.Ephemeral });
  if (i.user.id !== t.creatorDiscordId) return i.reply({ content: tt("Nur der Ersteller des Tickets kann auf diese Terminanfrage antworten."), flags: MessageFlags.Ephemeral });
  if (ev.ticketRsvpMessageId && i.message.id !== ev.ticketRsvpMessageId) return i.reply({ content: tt("Diese Anfrage ist veraltet – bitte die neueste Terminanfrage im Ticket beantworten."), flags: MessageFlags.Ephemeral });
  const key = answer as RsvpKey;
  const changed = ev.ticketRsvp !== key;
  const updated = await db.calendarEvent.update({ where: { id: ev.id }, data: { ticketRsvp: key, ticketRsvpAt: new Date() } });
  await i.update(rsvpMessage(updated, t.creatorDiscordId, t.assignee?.username ?? null));
  if (!changed) return;
  await db.ticketMessage.create({ data: { ticketId: t.id, source: "SYSTEM", authorName: "System", isStaff: true, syncStatus: "NOT_REQUIRED", content: tt("Terminanfrage „{0}“: {1} hat {2} geantwortet.", ev.title, t.creatorName, RSVP[key].text.replace(/^\S+ /, "").toLowerCase()) } });
  const notify = [...new Set([t.assigneeId, ev.creatorId].filter((x): x is string => !!x))];
  if (notify.length) {
    await notifyUsers(notify, { type: "event", title: `${RSVP[key].emoji} ${t.creatorName}: ${RSVP[key].text.replace(/^\S+ /, "")}`, body: `${ev.title} · ${ticketNo(t.number)}`, link: `/tickets/${t.number}` });
  }
  await recordEvent({ type: "ticket_event_rsvp", category: "tickets", module: "Tickets", actor: { id: null, label: t.creatorName }, source: "DISCORD", report: false, summary: tt("{0}: Terminanfrage {1} – {2}", ticketNo(t.number), RSVP[key].text.replace(/^\S+ /, "").toLowerCase(), ev.title) });
}

// ───────────── Umbenennen & Eskalation (aus dem Dashboard) ─────────────

async function ticketChannel(ticketId: string) {
  const t = await db.ticket.findUnique({ where: { id: ticketId }, include: { category: true } });
  if (!t?.discordChannelId) return null;
  const ch = await ctx.client!.channels.fetch(t.discordChannelId).catch(() => null);
  return ch?.type === ChannelType.GuildText ? { t, ch } : null;
}

export async function renameTicketInDiscord(ticketId: string, by: string) {
  const r = await ticketChannel(ticketId);
  if (!r) return tt("übersprungen (kein Kanal)");
  const { t, ch } = r;
  await ch.setTopic(`${ticketNo(t.number)} · ${t.category.label} · ${t.subject}`.slice(0, 1024), tt("Ticket umbenannt")).catch((e) => recordError("bot", e, "Ticket-Thema setzen"));
  await ch.send({ embeds: [new EmbedBuilder().setColor(COLORS.neutral).setDescription(tt("✏️ Ticket umbenannt von **{0}**\n> {1}", by, t.subject).slice(0, 4000))] });
}

export async function escalateInDiscord(p: { ticketId: string; level: number; name: string; roleIds: string[]; by: string; note: string | null }) {
  const r = await ticketChannel(p.ticketId);
  if (!r) return tt("übersprungen (kein Kanal)");
  const { ch } = r;
  const allow = { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true, EmbedLinks: true };
  const roles = p.roleIds.filter((id) => ch.guild.roles.cache.has(id));
  for (const id of roles) await ch.permissionOverwrites.edit(id, allow, { type: OverwriteType.Role, reason: tt("Eskalation Stufe {0}", p.level) }).catch((e) => recordError("bot", e, "Eskalation: Rollenzugriff"));
  await ch.send({
    content: roles.map((id) => `<@&${id}>`).join(" ") || undefined,
    embeds: [new EmbedBuilder().setColor(COLORS.warning).setTitle(tt("⬆️ Eskaliert an Stufe {0}: {1}", p.level, p.name).slice(0, 256)).setDescription(tt("Weitergegeben von **{0}**{1}", p.by, p.note ? `\n> ${p.note}` : "").slice(0, 4000))],
    allowedMentions: { roles },
  });
}

/** Rollen-Zugriff entfernen – Support-Rollen (Grundzugriff) bleiben unangetastet */
export async function setTicketRoleAccess(ticketId: string, roleId: string, mode: "add" | "remove") {
  const r = await ticketChannel(ticketId);
  if (!r) return tt("übersprungen (kein Kanal)");
  const { t, ch } = r;
  const base = new Set([...settings().supportRoleIds, ...t.category.supportRoleIds]);
  if (mode === "remove") {
    if (base.has(roleId)) return tt("übersprungen (Support-Rolle mit Grundzugriff)");
    await ch.permissionOverwrites.delete(roleId, tt("Zugriff im Dashboard entfernt")).catch(() => undefined);
  } else {
    await ch.permissionOverwrites.edit(roleId, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true }, { type: OverwriteType.Role });
  }
}
