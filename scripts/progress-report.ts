/**
 * Fortschrittsbericht einer Entwicklungsphase über das zentrale Reporting-System senden.
 *
 *   npm run report:progress -- --phase 4 --title "Tickets & Bewerbungen" --summary "…" [--next "…"] [--result "Erfolgreich"]
 *
 * Läuft über recordEvent → WebhookQueue → DISCORD_WEBHOOK_URL (dieselbe Pipeline wie alle Reports).
 * Ist kein Webhook konfiguriert, wird das ehrlich ausgegeben – es wird nichts als „gesendet“ behauptet.
 */
import "dotenv/config";
import { parseArgs } from "node:util";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { processWebhookQueue } from "@/lib/server/reporting";

const { values } = parseArgs({
  options: { phase: { type: "string" }, title: { type: "string" }, summary: { type: "string" }, next: { type: "string" }, result: { type: "string" }, actor: { type: "string" } },
});

async function main() {
  if (!values.phase || !values.title || !values.summary) {
    console.error('Aufruf: npm run report:progress -- --phase <n> --title "<Titel>" --summary "<Zusammenfassung>" [--next "<nächste Schritte>"]');
    process.exit(2);
  }
  const ev = await recordEvent({
    type: "progress_report", category: "system", module: "Entwicklung", actor: { id: null, label: values.actor ?? "Entwicklung" }, source: "SYSTEM",
    severity: "SUCCESS", result: values.result ?? "Erfolgreich",
    summary: `Phase ${values.phase} – ${values.title}`,
    fields: [
      { name: "Phase", value: String(values.phase), inline: true },
      { name: "Ergebnis", value: values.summary.slice(0, 1000) },
      ...(values.next ? [{ name: "Nächste Schritte", value: values.next.slice(0, 1000) }] : []),
    ],
  });
  if (!process.env.DISCORD_WEBHOOK_URL) {
    console.log("ℹ Bericht protokolliert, aber NICHT gesendet: DISCORD_WEBHOOK_URL ist nicht gesetzt.");
  } else {
    const r = await processWebhookQueue(20);
    const row = await db.webhookQueue.findUnique({ where: { systemEventId: ev.id } });
    console.log(row?.status === "SENT" ? "✔ Fortschrittsbericht an Discord gesendet." : `✖ Senden fehlgeschlagen (${row?.status ?? "?"}): ${row?.lastError ?? "unbekannt"} – der Worker versucht es erneut.`, r);
  }
  await db.$disconnect();
}
main().catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
