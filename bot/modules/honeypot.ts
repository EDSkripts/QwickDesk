/**
 * Honeypot-Moderator: ein Fallen-Kanal, den echte Mitglieder nicht nutzen.
 * Spam-Bots schreiben wahllos in alle Kanäle – wer hier schreibt, wird automatisch entfernt.
 * Team (Moderationsrechte, Mod-Rollen, ausgenommene Rollen) ist ausgenommen.
 */
import { createHash } from "node:crypto";
import { t } from "@/lib/i18n";
import { EmbedBuilder, PermissionFlagsBits, type Message } from "discord.js";
import { recordError } from "@/lib/server/events";
import { hex, textChannel } from "./common";
import { isModerator, perform } from "./moderation";
import { send } from "./server-log";
import { cfg, enabled, getBotState, setBotState } from "./state";

const recent = new Set<string>(); // doppelte Auslösung bei Nachrichten-Salven vermeiden

export async function onMessage(m: Message<true>): Promise<boolean> {
  if (!enabled("honeypot")) return false;
  const c = cfg("honeypot");
  if (!c.channelId || m.channelId !== c.channelId) return false;
  const member = m.member ?? (await m.guild.members.fetch(m.author.id).catch(() => null));
  if (!member) return false;
  // Team darf den Kanal nutzen (z. B. um die Warnung zu erklären)
  if (member.id === m.guild.ownerId || member.permissions.has(PermissionFlagsBits.ManageMessages)
    || c.exemptRoleIds.some((r) => member.roles.cache.has(r)) || (await isModerator(member))) return false;

  await m.delete().catch(() => undefined);
  if (recent.has(member.id)) return true;
  recent.add(member.id);
  setTimeout(() => recent.delete(member.id), 60_000);

  const reason = t("Honeypot: Nachricht im Fallen-Kanal #{0}", "name" in m.channel ? m.channel.name : m.channelId);
  const moderator = { id: null, tag: "Honeypot" };
  let done = "";
  try {
    switch (c.action) {
      case "BAN": await perform({ targetId: member.id, type: "BAN", reason, deleteDays: c.deleteDays, moderator, source: "SYSTEM" }); done = "gebannt"; break;
      case "SOFTBAN": await perform({ targetId: member.id, type: "KICK", softban: true, reason, deleteDays: c.deleteDays, moderator, source: "SYSTEM" }); done = t("entfernt (Softban, Nachrichten gelöscht)"); break;
      case "KICK": await perform({ targetId: member.id, type: "KICK", reason, moderator, source: "SYSTEM" }); done = "gekickt"; break;
      case "TIMEOUT": await perform({ targetId: member.id, type: "TIMEOUT", durationMin: c.timeoutMin, reason, moderator, source: "SYSTEM" }); done = "stummgeschaltet"; break;
    }
  } catch (e) {
    done = t("nicht möglich: {0}", e instanceof Error ? e.message : String(e));
    await recordError("bot", e, "Honeypot-Aktion");
  }
  const content = (m.content || t("_(kein Text)_")).slice(0, 1000);
  await send("honeypot", new EmbedBuilder().setColor(0xf0525f).setTitle(t("🍯 Honeypot ausgelöst"))
    .setAuthor({ name: member.user.tag, iconURL: member.user.displayAvatarURL() }).setThumbnail(member.user.displayAvatarURL({ size: 128 }))
    .addFields(
      { name: t("Mitglied"), value: `<@${member.id}> · \`${member.user.tag}\``, inline: true },
      { name: t("Ergebnis"), value: done, inline: true },
      { name: t("Konto erstellt"), value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
      { name: t("Nachricht"), value: content },
    ));
  return true;
}

/**
 * Warnhinweis im Fallen-Kanal anlegen bzw. aktualisieren (nur wenn sich Kanal oder Text geändert haben).
 * force: zusätzlich prüfen, ob die Nachricht noch existiert, und sie sonst neu posten.
 */
export async function ensureWarning(force = false): Promise<string> {
  if (!enabled("honeypot")) return t("Modul ausgeschaltet");
  const c = cfg("honeypot");
  const want = c.warning && c.channelId ? createHash("sha1").update(`${c.channelId}|${c.warningText}`).digest("hex") : null;
  const state = await getBotState<{ channelId: string; messageId: string; hash: string } | null>("honeypot:warning", null);
  if (state && state.hash === want) {
    if (!force) return t("Warnhinweis ist aktuell");
    const exists = await (await textChannel(state.channelId))?.messages.fetch(state.messageId).catch(() => null);
    if (exists) return t("Warnhinweis ist aktuell");
  }
  if (state) {
    const old = await textChannel(state.channelId);
    await old?.messages.delete(state.messageId).catch(() => undefined);
  }
  if (!want || !c.channelId) {
    await setBotState("honeypot:warning", null);
    return c.channelId ? t("Warnhinweis ist ausgeschaltet") : t("kein Fallen-Kanal gewählt");
  }
  const ch = await textChannel(c.channelId);
  if (!ch) throw new Error(t("Fallen-Kanal nicht gefunden – bitte im Dashboard einen Kanal wählen"));
  const msg = await ch.send({ embeds: [new EmbedBuilder().setColor(hex("#f0525f")).setDescription(c.warningText)], allowedMentions: { parse: [] } });
  await setBotState("honeypot:warning", { channelId: c.channelId, messageId: msg.id, hash: want });
  return t("Warnhinweis gepostet");
}
