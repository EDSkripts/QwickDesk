/**
 * Vorschau des Ticket-Panels im Report-Kanal (DISCORD_WEBHOOK_URL).
 *
 *   npm run report:panel
 *
 * Nutzt exakt denselben Aufbau wie der Bot (src/lib/bot/ticket-panel.ts): Logo, Kategorien, Hinweise,
 * Auslastung und Banner aus dem Dashboard. Ein normaler Webhook darf keine interaktiven Elemente senden –
 * statt des Auswahlmenüs steht ein Hinweis. Das funktionierende Panel postet der Bot (/setup panel bzw. Dashboard).
 */
import "dotenv/config";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { sendWebhook } from "@/lib/server/reporting";
import { renderPanel } from "@/lib/bot/panel-data";

async function main() {
  const url = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!url) {
    console.log("ℹ Nicht gesendet: DISCORD_WEBHOOK_URL ist nicht gesetzt.");
    return;
  }
  const guild = await db.discordGuild.findFirst({ orderBy: { updatedAt: "desc" } });
  const p = await renderPanel({ serverName: guild?.name ?? "Maavim Modding", interactive: false });

  const res = await sendWebhook(
    url,
    { username: "Maavim Modding Team Reports", flags: p.flags, components: p.components, allowed_mentions: { parse: [] } },
    p.files.map((f) => ({ name: f.name, data: f.data })),
    { withComponents: true },
  );

  await recordEvent({
    type: "panel_preview", category: "system", module: "Tickets", actor: { id: null, label: "Entwicklung" }, source: "SYSTEM",
    severity: res.ok ? "INFO" : "WARNING", result: res.ok ? "Gesendet" : "Fehlgeschlagen", report: false,
    summary: `Ticket-Panel-Vorschau ${res.ok ? "an den Report-Kanal gesendet" : "konnte nicht gesendet werden"} (${p.categories.length} Kategorien)`,
  });
  console.log(res.ok ? `✔ Panel-Vorschau gesendet (${p.categories.length} Kategorien).` : `✖ Senden fehlgeschlagen: ${res.error}`);
  if (!res.ok) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
