import { createHash } from "node:crypto";
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle,
  type ButtonInteraction, type GuildMember, type ModalSubmitInteraction,
} from "discord.js";
import { db } from "@/lib/server/db";
import { fillTemplate } from "@/lib/bot/modules";
import { captchaPng, randomCode } from "@/lib/bot/captcha-image";
import { recordError, recordEvent, SYSTEM_ACTOR } from "@/lib/server/events";
import { getGuild } from "../context";
import { hex, textChannel } from "./common";
import { cfg, enabled, getBotState, setBotState } from "./state";
import { giveJoinRoles } from "./welcome";

const hash = (code: string) => createHash("sha256").update(code.toUpperCase()).digest("hex");
const TTL = 10 * 60_000;

/** true = Mitglied muss sich erst verifizieren (Beitrittsrollen kommen danach). */
export async function onMemberJoin(m: GuildMember) {
  if (!enabled("captcha") || m.user.bot) return false;
  const c = cfg("captcha");
  if (!c.unverifiedRoleId && !c.verifiedRoleId) return false;
  if (c.unverifiedRoleId) await m.roles.add(c.unverifiedRoleId, "Captcha: noch nicht verifiziert").catch((e) => recordError("bot", e, "Captcha-Rolle vergeben"));
  return true;
}

export async function publish() {
  const c = cfg("captcha");
  const ch = await textChannel(c.verifyChannelId);
  if (!ch) throw new Error("Verifizierungskanal nicht gefunden");
  const g = await getGuild();
  const payload = {
    embeds: [new EmbedBuilder().setColor(hex(c.color)).setTitle(c.title).setDescription(fillTemplate(c.message, { server: g?.name ?? "" }))],
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId("captcha:start").setStyle(ButtonStyle.Success).setEmoji("✅").setLabel("Verifizieren"))],
  };
  const prev = await getBotState<{ channelId: string; messageId: string } | null>("captchaMessage", null);
  const old = prev?.channelId === ch.id ? await ch.messages.fetch(prev.messageId).catch(() => null) : null;
  const msg = old ? await old.edit(payload) : await ch.send(payload);
  await setBotState("captchaMessage", { channelId: ch.id, messageId: msg.id });
  return old ? "aktualisiert" : "veröffentlicht";
}

function needsVerification(m: GuildMember) {
  const c = cfg("captcha");
  if (c.unverifiedRoleId && m.roles.cache.has(c.unverifiedRoleId)) return true;
  return !!c.verifiedRoleId && !m.roles.cache.has(c.verifiedRoleId);
}

export async function start(i: ButtonInteraction) {
  if (!enabled("captcha") || !i.inCachedGuild()) return i.reply({ content: "Die Verifizierung ist derzeit deaktiviert.", flags: MessageFlags.Ephemeral });
  if (!needsVerification(i.member)) return i.reply({ content: "✅ Du bist bereits verifiziert.", flags: MessageFlags.Ephemeral });
  const c = cfg("captcha");
  const code = randomCode(c.length);
  await db.captchaChallenge.deleteMany({ where: { userId: i.user.id } });
  const ch = await db.captchaChallenge.create({ data: { userId: i.user.id, codeHash: hash(code), expiresAt: new Date(Date.now() + TTL) } });
  const file = new AttachmentBuilder(await captchaPng(code), { name: "captcha.png" });
  return i.reply({
    embeds: [new EmbedBuilder().setColor(hex(c.color)).setTitle("Gib den Code aus dem Bild ein").setDescription(`Groß-/Kleinschreibung ist egal. Gültig für 10 Minuten · ${c.attempts} Versuch(e).`).setImage("attachment://captcha.png")],
    files: [file],
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`captcha:enter:${ch.id}`).setStyle(ButtonStyle.Primary).setLabel("Code eingeben"))],
    flags: MessageFlags.Ephemeral,
  });
}

export async function openModal(i: ButtonInteraction, challengeId: string) {
  const modal = new ModalBuilder().setCustomId(`captcha:modal:${challengeId}`).setTitle("Verifizierung").addComponents(
    new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId("code").setLabel("Code aus dem Bild").setStyle(TextInputStyle.Short).setRequired(true).setMinLength(4).setMaxLength(8)),
  );
  return i.showModal(modal);
}

export async function submit(i: ModalSubmitInteraction, challengeId: string) {
  if (!i.inCachedGuild()) return;
  const c = cfg("captcha");
  const ch = await db.captchaChallenge.findUnique({ where: { id: challengeId } });
  if (!ch || ch.userId !== i.user.id || ch.expiresAt < new Date()) return i.reply({ content: "Dieser Code ist abgelaufen. Bitte klicke erneut auf **Verifizieren**.", flags: MessageFlags.Ephemeral });
  const input = i.fields.getTextInputValue("code").trim().replace(/\s/g, "");
  if (hash(input) !== ch.codeHash) {
    const attempts = ch.attempts + 1;
    if (attempts >= c.attempts) {
      await db.captchaChallenge.delete({ where: { id: ch.id } });
      await i.reply({ content: "❌ Zu viele Fehlversuche.", flags: MessageFlags.Ephemeral });
      if (i.member.kickable) await i.member.kick("Captcha: zu viele Fehlversuche").catch(() => undefined);
      return;
    }
    await db.captchaChallenge.update({ where: { id: ch.id }, data: { attempts } });
    return i.reply({ content: `❌ Falscher Code. Noch ${c.attempts - attempts} Versuch(e).`, flags: MessageFlags.Ephemeral });
  }
  await db.captchaChallenge.delete({ where: { id: ch.id } });
  if (c.unverifiedRoleId) await i.member.roles.remove(c.unverifiedRoleId, "Captcha bestanden").catch(() => undefined);
  if (c.verifiedRoleId) await i.member.roles.add(c.verifiedRoleId, "Captcha bestanden");
  await giveJoinRoles(i.member);
  await recordEvent({ type: "captcha_passed", category: "security", module: "Captcha", actor: SYSTEM_ACTOR, source: "DISCORD", report: false, summary: `${i.user.username} hat sich verifiziert` });
  return i.reply({ content: "✅ Verifiziert – willkommen! Du hast jetzt Zugriff auf den Server.", flags: MessageFlags.Ephemeral });
}

/** Nicht verifizierte Mitglieder nach Ablauf kicken (minütlich). */
export async function kickUnverified() {
  if (!enabled("captcha")) return;
  const c = cfg("captcha");
  if (!c.kickAfterMinutes || !c.unverifiedRoleId) return;
  const g = await getGuild();
  const role = g?.roles.cache.get(c.unverifiedRoleId);
  if (!role) return;
  const limit = Date.now() - c.kickAfterMinutes * 60_000;
  for (const m of role.members.values()) {
    if (m.joinedTimestamp && m.joinedTimestamp < limit && m.kickable) {
      await m.send(`Du wurdest von **${g!.name}** entfernt, weil die Verifizierung nicht abgeschlossen wurde. Du kannst jederzeit erneut beitreten.`).catch(() => undefined);
      await m.kick("Captcha nicht abgeschlossen").catch((e) => recordError("bot", e, "Unverifiziert kicken"));
    }
  }
  await db.captchaChallenge.deleteMany({ where: { expiresAt: { lt: new Date() } } });
}
