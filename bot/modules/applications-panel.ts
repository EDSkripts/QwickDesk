/**
 * Bewerbungs-Panel: feste Nachricht mit Knopf „Jetzt bewerben“ in einem Kanal.
 * Klick → Position wählen → Formular in Discord (derselbe Ablauf wie /bewerbung).
 * So können sich User bewerben, ohne dass der Server eine eigene Webseite braucht.
 */
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, type ButtonInteraction } from "discord.js";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { recordError } from "@/lib/server/events";
import { startApplication } from "../applications";
import { textChannel } from "./common";
import { cfg, enabled, getBotState, setBotState } from "./state";

type PanelState = { channelId: string | null; messageId: string | null };
const PANEL_KEY = "applications.panel";

async function panelPayload() {
  const c = cfg("applications");
  const positions = c.showPositions
    ? await db.applicationPosition.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { name: "asc" }], take: 25, select: { name: true, description: true } })
    : [];
  const embed = new EmbedBuilder()
    .setColor(parseInt(c.color.slice(1), 16))
    .setTitle(c.panelTitle.slice(0, 256) || t("📋 Bewerbungen"))
    .setDescription(c.panelText.slice(0, 3500) || null);
  if (c.showPositions) {
    const list = positions.length
      ? positions.map((p) => `• **${p.name}**${p.description ? ` – ${p.description.replace(/\s+/g, " ").slice(0, 120)}` : ""}`).join("\n").slice(0, 1024)
      : t("Im Moment sind keine Positionen offen.");
    embed.addFields({ name: t("Offene Positionen"), value: list });
  }
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("app:start").setLabel((c.panelButton || t("Jetzt bewerben")).slice(0, 80)).setEmoji("📋").setStyle(ButtonStyle.Primary).setDisabled(c.showPositions && !positions.length),
  );
  return { embeds: [embed], components: [row], allowedMentions: { parse: [] as [] } };
}

/** Panel posten oder aktualisieren (bei neuem Kanal: alte Nachricht entfernen, neu posten). */
export async function publishPanel() {
  const c = cfg("applications");
  const ch = await textChannel(c.channelId);
  if (!ch) throw new Error(t("Kanal für das Bewerbungs-Panel nicht gefunden – bitte im Dashboard einen Kanal wählen"));
  const st = await getBotState<PanelState>(PANEL_KEY, { channelId: null, messageId: null });
  const data = await panelPayload();
  const existing = st.messageId && st.channelId === ch.id ? await ch.messages.fetch(st.messageId).catch(() => null) : null;
  if (existing) { await existing.edit(data); return "aktualisiert"; }
  if (st.messageId && st.channelId) await (await textChannel(st.channelId))?.messages.delete(st.messageId).catch(() => undefined);
  const msg = await ch.send(data);
  await setBotState(PANEL_KEY, { channelId: ch.id, messageId: msg.id });
  return "gepostet";
}

/** Nach Änderungen an Positionen die Liste im Panel auffrischen – nur wenn es schon steht. */
export async function refreshPanel() {
  if (!enabled("applications")) return t("Modul aus");
  const st = await getBotState<PanelState>(PANEL_KEY, { channelId: null, messageId: null });
  if (!st.messageId) return t("kein Panel");
  return publishPanel().catch((e) => { void recordError("bot", e, "Bewerbungs-Panel"); return t("Fehler"); });
}

/** Klick auf „Jetzt bewerben“ */
export async function onStart(i: ButtonInteraction) {
  if (!enabled("applications")) return i.reply({ content: t("Bewerbungen sind im Moment geschlossen."), ephemeral: true });
  return startApplication(i);
}
