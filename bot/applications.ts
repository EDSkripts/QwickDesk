import {
  ActionRowBuilder, ButtonBuilder, MessageFlags, ButtonStyle, EmbedBuilder, ModalBuilder, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle,
  type ButtonInteraction, type ChatInputCommandInteraction, type ModalSubmitInteraction, type StringSelectMenuInteraction,
} from "discord.js";
import type { ApplicationQuestion as ApplicationQuestionRow, ApplicationStatus } from "@/generated/prisma/client";

type ApplicationQuestion = Omit<ApplicationQuestionRow, "options"> & { options: string[] };
import { db } from "@/lib/server/db";
import { LABELS, applicationNo } from "@/lib/format";
import { ApplicationError, questionsFor, setApplicationStatus, submitApplication, validateAnswer } from "@/lib/services/applications";
import { COLORS, appUrl, ctx, settings } from "./context";
import { hasPerm, linkedUser } from "./perms";
import { isLocked } from "./modules/state";

/**
 * Bewerbungsablauf in Discord:
 *   /bewerbung → Position wählen → Formular in Schritten zu je max. 5 Feldern (Discord-Limit pro Modal).
 *   Zwischen zwei Modals ist ein Klick auf „Weiter“ nötig (Discord erlaubt kein Modal direkt nach einem Modal).
 * Zwischenstände liegen nur im Arbeitsspeicher (30 Min.) und werden erst nach dem letzten Schritt gespeichert.
 */
const PER_STEP = 5;
const drafts = new Map<string, { positionId: string; answers: Record<string, string>; expires: number }>();
const draftKey = (userId: string, positionId: string) => `${userId}:${positionId}`;

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of drafts) if (v.expires < now) drafts.delete(k);
}, 60_000).unref();

const STATUS_COLOR: Record<ApplicationStatus, number> = { NEW: COLORS.brand, IN_REVIEW: COLORS.warning, INTERVIEW: COLORS.violet, ACCEPTED: COLORS.success, REJECTED: COLORS.danger, ON_HOLD: COLORS.neutral };

export async function startApplication(i: ChatInputCommandInteraction | ButtonInteraction) {
  if (isLocked("applications")) return i.reply({ content: "Bewerbungen sind auf diesem Server noch nicht freigeschaltet.", flags: MessageFlags.Ephemeral });
  const positions = await db.applicationPosition.findMany({ where: { active: true }, orderBy: { position: "asc" }, take: 25 });
  if (!positions.length) return i.reply({ content: "Derzeit sind keine Bewerbungen möglich.", ephemeral: true });
  if (positions.length === 1) return showStep(i, positions[0]!.id, 0);
  const menu = new StringSelectMenuBuilder().setCustomId("app:position").setPlaceholder("Für welche Position möchtest du dich bewerben?")
    .addOptions(positions.map((p) => ({ label: p.name.slice(0, 100), value: p.id, description: p.description?.slice(0, 100) || undefined })));
  await i.reply({ content: "Wähle die Position aus:", components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)], ephemeral: true });
}

export async function onPositionSelected(i: StringSelectMenuInteraction) {
  await showStep(i, i.values[0]!, 0);
}

function buildModal(positionId: string, step: number, steps: number, qs: ApplicationQuestion[], positionName: string) {
  const modal = new ModalBuilder().setCustomId(`app:modal:${positionId}:${step}`).setTitle(`Bewerbung ${positionName}${steps > 1 ? ` (${step + 1}/${steps})` : ""}`.slice(0, 45));
  for (const q of qs) {
    const input = new TextInputBuilder()
      .setCustomId(q.id)
      .setLabel(q.label.slice(0, 45))
      .setStyle(q.type === "LONG_TEXT" ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(q.required)
      .setMaxLength(Math.min(q.maxLength ?? (q.type === "LONG_TEXT" ? 1500 : 200), 4000));
    if (q.minLength) input.setMinLength(Math.min(q.minLength, 4000));
    const placeholder = q.type === "SELECT" ? `Eine von: ${q.options.join(", ")}` : q.placeholder;
    if (placeholder) input.setPlaceholder(placeholder.slice(0, 100));
    modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
  }
  return modal;
}

async function showStep(i: ChatInputCommandInteraction | StringSelectMenuInteraction | ButtonInteraction, positionId: string, step: number) {
  const position = await db.applicationPosition.findUnique({ where: { id: positionId } });
  if (!position?.active) return i.reply({ content: "Diese Position nimmt keine Bewerbungen mehr an.", ephemeral: true });
  const open = await db.application.findFirst({ where: { applicantDiscordId: i.user.id, positionId, status: { in: ["NEW", "IN_REVIEW", "INTERVIEW", "ON_HOLD"] } } });
  if (open) return i.reply({ content: `Du hast bereits eine offene Bewerbung (${applicationNo(open.number)}) für ${position.name}. Status: ${LABELS.applicationStatus[open.status]}.`, ephemeral: true });
  const questions = await questionsFor(positionId);
  if (!questions.length) return i.reply({ content: "Für diese Position ist noch kein Formular eingerichtet.", ephemeral: true });
  const steps = Math.ceil(questions.length / PER_STEP);
  if (step === 0) drafts.set(draftKey(i.user.id, positionId), { positionId, answers: {}, expires: Date.now() + 30 * 60_000 });
  await i.showModal(buildModal(positionId, step, steps, questions.slice(step * PER_STEP, step * PER_STEP + PER_STEP), position.name));
}

export async function onNextStep(i: ButtonInteraction, positionId: string, step: number) {
  if (!drafts.has(draftKey(i.user.id, positionId))) return i.reply({ content: "Deine Sitzung ist abgelaufen. Bitte starte die Bewerbung neu (Knopf „Jetzt bewerben“ oder /bewerbung).", ephemeral: true });
  await showStep(i, positionId, step);
}

export async function onApplicationModal(i: ModalSubmitInteraction, positionId: string, step: number) {
  const key = draftKey(i.user.id, positionId);
  const draft = drafts.get(key);
  if (!draft) return i.reply({ content: "Deine Sitzung ist abgelaufen. Bitte starte mit /bewerbung neu.", ephemeral: true });
  const questions = await questionsFor(positionId);
  const stepQs = questions.slice(step * PER_STEP, step * PER_STEP + PER_STEP);
  for (const q of stepQs) {
    let value = "";
    try { value = i.fields.getTextInputValue(q.id); } catch { /* Feld fehlt (Formular wurde zwischenzeitlich geändert) */ }
    const err = validateAnswer(q, value);
    if (err) {
      const retry = new ButtonBuilder().setCustomId(`app:next:${positionId}:${step}`).setLabel("Schritt wiederholen").setStyle(ButtonStyle.Secondary);
      return i.reply({ content: `⚠️ ${err}`, components: [new ActionRowBuilder<ButtonBuilder>().addComponents(retry)], ephemeral: true });
    }
    draft.answers[q.id] = value;
  }
  draft.expires = Date.now() + 30 * 60_000;
  const steps = Math.ceil(questions.length / PER_STEP);
  if (step + 1 < steps) {
    const next = new ButtonBuilder().setCustomId(`app:next:${positionId}:${step + 1}`).setLabel(`Weiter (${step + 2}/${steps})`).setStyle(ButtonStyle.Primary);
    const payload = { content: `Schritt ${step + 1} von ${steps} gespeichert.`, components: [new ActionRowBuilder<ButtonBuilder>().addComponents(next)] };
    return i.isFromMessage() ? i.update(payload) : i.reply({ ...payload, ephemeral: true });
  }

  await i.deferReply({ ephemeral: true });
  try {
    const app = await submitApplication({
      positionId, applicantName: i.user.globalName ?? i.user.username, applicantDiscordId: i.user.id, applicantDiscordTag: i.user.username, answers: draft.answers, source: "DISCORD",
    });
    drafts.delete(key);
    await i.editReply(`✅ Danke! Deine Bewerbung ${applicationNo(app.number)} ist eingegangen. Mit /bewerbung-status kannst du den Stand jederzeit abfragen.`);
  } catch (e) {
    if (e instanceof ApplicationError) return i.editReply(`⚠️ ${e.message}`);
    throw e;
  }
}

export async function statusCommand(i: ChatInputCommandInteraction) {
  const apps = await db.application.findMany({ where: { applicantDiscordId: i.user.id }, include: { jobPosition: true }, orderBy: { submittedAt: "desc" }, take: 10 });
  if (!apps.length) return i.reply({ content: "Du hast noch keine Bewerbungen eingereicht. Starte mit /bewerbung.", ephemeral: true });
  const embed = new EmbedBuilder().setTitle("Deine Bewerbungen").setColor(COLORS.brand)
    .setDescription(apps.map((a) => `**${applicationNo(a.number)}** · ${a.jobPosition.name} · ${LABELS.applicationStatus[a.status]} · <t:${Math.floor(a.submittedAt.getTime() / 1000)}:d>`).join("\n"));
  await i.reply({ embeds: [embed], ephemeral: true });
}

// ───────────── Team-Seite: Embed im Bewerbungskanal mit Entscheidungs-Buttons ─────────────

function decisionRow(applicationId: string, status: ApplicationStatus) {
  const final = status === "ACCEPTED" || status === "REJECTED";
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`app:accept:${applicationId}`).setLabel("Annehmen").setStyle(ButtonStyle.Success).setDisabled(final),
    new ButtonBuilder().setCustomId(`app:reject:${applicationId}`).setLabel("Ablehnen").setStyle(ButtonStyle.Danger).setDisabled(final),
    new ButtonBuilder().setCustomId(`app:review:${applicationId}`).setLabel("In Prüfung").setStyle(ButtonStyle.Secondary).setDisabled(final || status === "IN_REVIEW"),
    new ButtonBuilder().setLabel("Im Dashboard öffnen").setStyle(ButtonStyle.Link).setURL(`${appUrl()}/applications`),
  );
}

async function applicationEmbed(applicationId: string) {
  const a = await db.application.findUnique({ where: { id: applicationId }, include: { jobPosition: true, assignee: true, _count: { select: { answers: true } }, attachments: { select: { filename: true, mimeType: true }, take: 5 } } });
  if (!a) return null;
  const fileIcon = (m: string) => (m.startsWith("video/") ? "🎬" : m.startsWith("image/") ? "🖼️" : m.startsWith("audio/") ? "🎵" : m === "application/pdf" ? "📄" : "📎");
  // Bewusst ohne Antworten: diese sind nur im geschützten Dashboard einsehbar.
  const embed = new EmbedBuilder()
    .setTitle(`📋 Bewerbung ${applicationNo(a.number)} – ${a.jobPosition.name}`)
    .setColor(STATUS_COLOR[a.status])
    .addFields(
      { name: "Bewerber", value: a.applicantDiscordId ? `<@${a.applicantDiscordId}>` : a.applicantDiscordTag ? `Discord: \`${a.applicantDiscordTag}\`${a.applicantName.toLowerCase() !== a.applicantDiscordTag ? `\n${a.applicantName}` : ""}` : a.applicantName, inline: true },
      { name: "Status", value: LABELS.applicationStatus[a.status], inline: true },
      { name: "Antworten", value: `${a._count.answers} Felder – im Dashboard einsehbar`, inline: true },
      ...(a.attachments.length ? [{ name: `Anhänge (${a.attachments.length})`, value: a.attachments.map((f) => `${fileIcon(f.mimeType)} ${f.filename.replace(/[\\`*_~|]/g, "")}`).join("\n").slice(0, 1000) + "\n– im Dashboard einsehbar", inline: false }] : []),
      ...(a.source === "WEB" ? [{ name: "Eingang", value: a.applicantDiscordId ? "🌐 über die Webseite · Discord-Mitgliedschaft geprüft" : "🌐 über die Webseite (Discord-Name nicht verifiziert)", inline: false }] : []),
    )
    .setTimestamp(a.submittedAt);
  return { a, payload: { embeds: [embed], components: [decisionRow(a.id, a.status)] } };
}

export async function postApplication(applicationId: string) {
  const s = settings();
  if (!s.notifyApplications || !s.applicationChannelId) return "kein Bewerbungskanal";
  const built = await applicationEmbed(applicationId);
  if (!built) return "nicht gefunden";
  if (built.a.discordMessageId) return "bereits gepostet";
  const ch = await ctx.client!.channels.fetch(s.applicationChannelId).catch(() => null);
  if (!ch?.isSendable()) throw new Error("Bewerbungskanal nicht erreichbar");
  const pings = s.applicationPingRoleIds.filter((id) => /^\d{17,20}$/.test(id));
  const msg = await ch.send({
    ...built.payload,
    ...(pings.length ? { content: `${pings.map((id) => `<@&${id}>`).join(" ")} Neue Bewerbung eingegangen!`, allowedMentions: { roles: pings } } : {}),
  });
  await db.application.update({ where: { id: applicationId }, data: { discordMessageId: msg.id, discordChannelId: ch.id } });
  return "gepostet";
}

export async function onStatusChanged(payload: { applicationId: string; status: ApplicationStatus; message: string | null; notifyApplicant: boolean }) {
  const built = await applicationEmbed(payload.applicationId);
  if (!built) return "nicht gefunden";
  const { a } = built;
  if (a.discordChannelId && a.discordMessageId) {
    const ch = await ctx.client!.channels.fetch(a.discordChannelId).catch(() => null);
    if (ch?.isTextBased()) {
      const msg = await ch.messages.fetch(a.discordMessageId).catch(() => null);
      await msg?.edit(built.payload);
    }
  }
  const s = settings();
  if (payload.notifyApplicant && s.dmApplicants && a.applicantDiscordId) {
    const text = payload.status === "ACCEPTED" ? `🎉 Glückwunsch! Deine Bewerbung ${applicationNo(a.number)} als **${a.jobPosition.name}** wurde angenommen.`
      : payload.status === "REJECTED" ? `Deine Bewerbung ${applicationNo(a.number)} als **${a.jobPosition.name}** wurde leider abgelehnt. Danke für dein Interesse!`
        : payload.status === "INTERVIEW" ? `Zu deiner Bewerbung ${applicationNo(a.number)} wurde ein Gespräch geplant. Das Team meldet sich mit den Details.`
          : null;
    if (text) {
      const user = await ctx.client!.users.fetch(a.applicantDiscordId).catch(() => null);
      await user?.send(`${text}${payload.message ? `\n\n> ${payload.message.slice(0, 900)}` : ""}`).catch(() => undefined);
    }
  }
  if (payload.status === "ACCEPTED" && a.jobPosition.discordRoleId && a.applicantDiscordId) {
    const guild = ctx.client!.guilds.cache.get(s.guildId ?? process.env.DISCORD_GUILD_ID ?? "");
    const member = await guild?.members.fetch(a.applicantDiscordId).catch(() => null);
    await member?.roles.add(a.jobPosition.discordRoleId, `Bewerbung ${applicationNo(a.number)} angenommen`).catch(() => undefined);
  }
  return "aktualisiert";
}

export async function onDecisionButton(i: ButtonInteraction, action: "accept" | "reject" | "review", applicationId: string) {
  const linked = await linkedUser(i.user.id);
  const needed = action === "review" ? "applications.edit" : "applications.decide";
  if (!hasPerm(linked, needed)) return i.reply({ content: "Dafür fehlt dir die Berechtigung im Team-Dashboard (Discord-Konto verknüpft?).", ephemeral: true });
  if (action === "review") {
    await setApplicationStatus({ applicationId, status: "IN_REVIEW", actor: { id: linked!.id, label: linked!.label }, source: "DISCORD" });
    return i.reply({ content: "Status auf „In Prüfung“ gesetzt.", ephemeral: true });
  }
  await i.showModal(
    new ModalBuilder().setCustomId(`app:decide:${action}:${applicationId}`).setTitle(action === "accept" ? "Bewerbung annehmen" : "Bewerbung ablehnen").addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("message").setLabel("Nachricht an den Bewerber (optional)").setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(1000)),
    ),
  );
}

export async function onDecisionModal(i: ModalSubmitInteraction, action: "accept" | "reject", applicationId: string) {
  const linked = await linkedUser(i.user.id);
  if (!hasPerm(linked, "applications.decide")) return i.reply({ content: "Keine Berechtigung.", ephemeral: true });
  try {
    await setApplicationStatus({ applicationId, status: action === "accept" ? "ACCEPTED" : "REJECTED", actor: { id: linked!.id, label: linked!.label }, source: "DISCORD", message: i.fields.getTextInputValue("message") || null });
    await i.reply({ content: action === "accept" ? "Bewerbung angenommen." : "Bewerbung abgelehnt.", ephemeral: true });
  } catch (e) {
    if (e instanceof ApplicationError) return i.reply({ content: e.message, ephemeral: true });
    throw e;
  }
}

export async function deleteApplicationMessage(channelId: string, messageId: string) {
  const ch = await ctx.client!.channels.fetch(channelId).catch(() => null);
  if (ch?.isTextBased()) await (await ch.messages.fetch(messageId).catch(() => null))?.delete().catch(() => undefined);
}
