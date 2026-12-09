/**
 * Vorschau des Ticket-Panels im Report-Kanal (DISCORD_WEBHOOK_URL).
 *
 *   npm run report:panel
 *
 * Nutzt dieselben Daten wie der Bot (Panel-Titel, -Text, -Farbe und aktive Ticket-Kategorien aus der DB).
 * Ein normaler Webhook kann keine interaktiven Auswahlmenüs senden – die Kategorien werden deshalb
 * als Liste gezeigt. Das funktionierende Panel postet der Bot mit /setup panel bzw. im Dashboard.
 */
import "dotenv/config";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { sendWebhook } from "@/lib/server/reporting";

const DEFAULTS = {
  panelTitle: "Support & Anliegen",
  panelDescription: "Wähle unten eine Kategorie aus, um ein privates Ticket mit unserem Team zu eröffnen.",
  panelColor: "#3b82f6",
};

async function main() {
  const url = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!url) {
    console.log("ℹ Nicht gesendet: DISCORD_WEBHOOK_URL ist nicht gesetzt.");
    return;
  }
  const s = (await db.discordSettings.findUnique({ where: { id: "default" } })) ?? DEFAULTS;
  const cats = await db.ticketCategory.findMany({ where: { active: true }, orderBy: { position: "asc" }, take: 25 });
  const color = parseInt((s.panelColor || DEFAULTS.panelColor).slice(1), 16);

  // 1:1 wie das Bot-Panel (bot/tickets.ts → buildPanel)
  const panel = {
    title: s.panelTitle || DEFAULTS.panelTitle,
    description: s.panelDescription || DEFAULTS.panelDescription,
    color,
    footer: { text: "Maavim Modding Team · Support" },
  };
  // Inhalt des Auswahlmenüs „Kategorie auswählen …“
  const menu = {
    color,
    title: "▾ Kategorie auswählen …",
    description: cats.length
      ? cats.map((c) => `${c.emoji ?? "•"} **${c.label}**${c.description ? `\n-# ${c.description}` : ""}`).join("\n")
      : "_Keine aktiven Kategorien – im Dashboard unter Tickets anlegen._",
  };

  const res = await sendWebhook(url, {
    username: "Maavim Modding Team Reports",
    content: "**Vorschau: Ticket-Panel für die User**\nSo sieht das Panel aus, das der Bot im Support-Kanal veröffentlicht. Das Auswahlmenü ist hier als Liste dargestellt – auswählbar ist es nur im echten Panel (`/setup panel`).",
    embeds: [panel, menu],
    allowed_mentions: { parse: [] },
  });

  await recordEvent({
    type: "panel_preview", category: "system", module: "Tickets", actor: { id: null, label: "Entwicklung" }, source: "SYSTEM",
    severity: res.ok ? "INFO" : "WARNING", result: res.ok ? "Gesendet" : "Fehlgeschlagen", report: false,
    summary: `Ticket-Panel-Vorschau ${res.ok ? "an den Report-Kanal gesendet" : "konnte nicht gesendet werden"} (${cats.length} Kategorien)`,
  });
  console.log(res.ok ? `✔ Panel-Vorschau gesendet (${cats.length} Kategorien).` : `✖ Senden fehlgeschlagen: ${res.error}`);
  if (!res.ok) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
