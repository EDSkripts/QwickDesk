/**
 * Fortschritts-/Update-Report an DISCORD_WEBHOOK_URL – optional mit Screenshots und Commit-Infos.
 *
 *   npm run report:progress -- --title "Tickets & Bewerbungen" --summary "…" [optionen]
 *
 *   --phase <n>            Entwicklungsphase (Titel wird „Phase n – …“)
 *   --type <art>           update | feature | fix | change | release (Standard: update, bei --phase: phase)
 *   --next "<text>"        nächste Schritte
 *   --commit               letzten Git-Commit (Hash, Nachricht, geänderte Dateien) anhängen
 *   --screenshots [seiten] Screenshots der laufenden App aufnehmen; ohne Wert alle Standardseiten,
 *                          sonst kommagetrennt, z. B. "dashboard,tickets"
 *   --image <pfad>         vorhandenes Bild anhängen (mehrfach möglich)
 *   --base <url>           Basis-URL der App für Screenshots (Standard http://localhost:3000)
 *
 * Der Report wird als System-Ereignis protokolliert und direkt (mit Bildern) gesendet. Schlägt der
 * Versand fehl, wird er ohne Bilder in die Report-Queue gelegt und vom Worker erneut versucht.
 * Ist kein Webhook konfiguriert, wird das ehrlich ausgegeben – nichts wird als „gesendet“ behauptet.
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { buildReportEmbed, sendWebhook, type WebhookFile } from "@/lib/server/reporting";
import { captureScreenshots, DEFAULT_PAGES } from "./screenshots";

const TYPE_LABEL: Record<string, string> = { phase: "Phase abgeschlossen", update: "Update", feature: "Neue Funktion", fix: "Fehlerbehebung", change: "Änderung", release: "Release" };
const MAX_IMAGES = 10; // Discord-Limit pro Nachricht
const GALLERY = 4; // Discord zeigt bis zu 4 Bilder als Galerie in einem Embed

// "--screenshots" ohne Wert erlauben
const argv = process.argv.slice(2).flatMap((a, i, all) => (a === "--screenshots" && (!all[i + 1] || all[i + 1].startsWith("--")) ? [a, "all"] : [a]));
const { values } = parseArgs({
  args: argv,
  options: {
    phase: { type: "string" }, title: { type: "string" }, summary: { type: "string" }, next: { type: "string" }, result: { type: "string" },
    actor: { type: "string" }, type: { type: "string" }, commit: { type: "boolean" }, screenshots: { type: "string" },
    image: { type: "string", multiple: true }, base: { type: "string" },
  },
});

function git(args: string[]) {
  try { return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; }
}

function commitFields() {
  const hash = git(["log", "-1", "--format=%h"]);
  if (!hash) return [];
  const subject = git(["log", "-1", "--format=%s"]);
  const stat = git(["show", "--stat", "--format=", "HEAD"]).split("\n");
  const summaryLine = stat.pop()?.trim() ?? "";
  const files = stat.map((l) => l.trim().split("|")[0].trim()).filter(Boolean);
  const list = files.slice(0, 15).map((f) => `• ${f}`).join("\n") + (files.length > 15 ? `\n… und ${files.length - 15} weitere` : "");
  return [
    { name: "Commit", value: `\`${hash}\` ${subject}`.slice(0, 1000) },
    { name: "Änderungen", value: summaryLine || "—" },
    ...(list ? [{ name: "Geänderte Dateien", value: list.slice(0, 1000) }] : []),
  ];
}

async function main() {
  if (!values.title || !values.summary) {
    console.error('Aufruf: npm run report:progress -- --title "<Titel>" --summary "<Zusammenfassung>" [--phase n] [--type update] [--commit] [--screenshots] [--image pfad] [--next "…"]');
    process.exit(2);
  }
  const type = values.type ?? (values.phase ? "phase" : "update");
  const heading = values.phase ? `Phase ${values.phase} – ${values.title}` : `${TYPE_LABEL[type] ?? "Update"}: ${values.title}`;

  // Bilder sammeln
  const images: { label: string; file: string }[] = (values.image ?? []).map((f) => ({ label: path.basename(f), file: path.resolve(f) }));
  if (values.screenshots) {
    const pages = values.screenshots === "all" ? DEFAULT_PAGES : values.screenshots.split(",").map((s) => s.trim()).filter(Boolean);
    try {
      const shots = await captureScreenshots({ base: values.base, pages });
      images.push(...shots.files.map((s) => ({ label: s.route === "/" ? "Startseite" : s.route, file: s.file })));
      console.log(`📸 ${shots.files.length} Screenshots aufgenommen (${shots.outDir})`);
    } catch (e) {
      console.warn(`⚠ Screenshots nicht möglich: ${e instanceof Error ? e.message : e} – Report wird ohne Bilder gesendet.`);
    }
  }
  if (images.length > MAX_IMAGES) console.warn(`⚠ ${images.length} Bilder – nur die ersten ${MAX_IMAGES} werden angehängt.`);
  const attach = images.slice(0, MAX_IMAGES);

  const fields = [
    ...(values.phase ? [{ name: "Phase", value: String(values.phase), inline: true }] : []),
    { name: "Art", value: TYPE_LABEL[type] ?? type, inline: true },
    { name: "Ergebnis", value: values.summary.slice(0, 1000), inline: false },
    ...(values.commit ? commitFields().map((f) => ({ ...f, inline: false })) : []),
    ...(values.next ? [{ name: "Nächste Schritte", value: values.next.slice(0, 1000), inline: false }] : []),
    ...(attach.length ? [{ name: "Screenshots", value: attach.map((a) => a.label).join(", ").slice(0, 1000), inline: false }] : []),
  ];

  // Protokollieren ohne Queue – gesendet wird direkt mit Bildern
  const ev = await recordEvent({
    type: "progress_report", category: "system", module: "Entwicklung", actor: { id: null, label: values.actor ?? "Entwicklung" }, source: "SYSTEM",
    severity: "SUCCESS", result: values.result ?? "Erfolgreich", summary: heading, fields, report: false,
  });

  const url = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!url) {
    console.log("ℹ Bericht protokolliert, aber NICHT gesendet: DISCORD_WEBHOOK_URL ist nicht gesetzt.");
    return;
  }

  const files: WebhookFile[] = await Promise.all(attach.map(async (a, i) => ({ name: `bild-${i + 1}${path.extname(a.file) || ".png"}`, data: await readFile(a.file) })));
  // Erste Nachricht: Report-Embed + bis zu 4 Bilder als Galerie (gleiche URL gruppiert die Embeds)
  const galleryUrl = (process.env.APP_URL || "https://nexora.local").replace(/\/$/, "") + `/#report-${ev.id}`;
  const main = { ...buildReportEmbed(ev), url: galleryUrl, ...(files[0] ? { image: { url: `attachment://${files[0].name}` } } : {}) };
  const chunks: WebhookFile[][] = [];
  for (let i = 0; i < files.length; i += GALLERY) chunks.push(files.slice(i, i + GALLERY));

  let ok = true;
  let error = "";
  for (let c = 0; c < Math.max(chunks.length, 1); c++) {
    const chunk = chunks[c] ?? [];
    const embeds = c === 0
      ? [main, ...chunk.slice(1).map((f) => ({ url: galleryUrl, image: { url: `attachment://${f.name}` } }))]
      : chunk.map((f, i) => ({ url: `${galleryUrl}-${c}`, ...(i === 0 ? { title: `${heading} – weitere Screenshots`, color: main.color } : {}), image: { url: `attachment://${f.name}` } }));
    const res = await sendWebhook(url, { username: "Maavim Modding Team Reports", embeds, allowed_mentions: { parse: [] } }, chunk);
    if (!res.ok) { ok = false; error = res.error; break; }
  }

  if (ok) {
    console.log(`✔ Report an Discord gesendet${files.length ? ` (mit ${files.length} Bild${files.length === 1 ? "" : "ern"})` : ""}.`);
  } else {
    await db.webhookQueue.create({ data: { systemEventId: ev.id } });
    console.error(`✖ Senden fehlgeschlagen: ${error} – Report (ohne Bilder) liegt in der Queue, der Worker versucht es erneut.`);
    process.exitCode = 1;
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
