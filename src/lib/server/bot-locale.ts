import { DOC_CATEGORIES, PANEL_TEXTS, POSITIONS, QUESTIONS, TICKET_CATEGORIES } from "@/lib/default-content";
import { DEFAULT_ROLES } from "@/lib/permissions";
import { translate, type Locale } from "@/lib/i18n";
import { db } from "./db";

/** Text der anderen Sprache, falls der gespeicherte Wert noch der Standardtext ist – sonst undefined (nicht ändern). */
export function swapped(value: string | null | undefined, german: string | null | undefined, to: Locale) {
  if (!value || !german) return undefined;
  const from = translate(to === "de" ? "en" : "de", german);
  const next = translate(to, german);
  return value === from && next !== from ? next : undefined;
}

/** Bot-Sprache des aktuellen Servers umstellen und noch unveränderte Grunddaten mit übersetzen. */
export async function switchBotLocale(to: Locale) {
  const s = await db.discordSettings.findUnique({ where: { id: "default" } });
  const panel = Object.fromEntries(Object.entries(PANEL_TEXTS).map(([k, v]) => [k, swapped((s as Record<string, unknown> | null)?.[k] as string, v, to)]).filter(([, v]) => v));
  await db.discordSettings.upsert({ where: { id: "default" }, create: { id: "default", botLocale: to }, update: { botLocale: to, ...panel } });

  const cats = await db.ticketCategory.findMany();
  for (const c of TICKET_CATEGORIES) {
    const row = cats.find((x) => x.key === c.key);
    if (row) await db.ticketCategory.update({ where: { id: row.id }, data: { label: swapped(row.label, c.label, to), description: swapped(row.description, c.description, to), panelText: swapped(row.panelText, c.panelText, to) } });
  }
  const positions = await db.applicationPosition.findMany();
  for (const p of POSITIONS) {
    const row = positions.find((x) => x.key === p.key);
    if (row) await db.applicationPosition.update({ where: { id: row.id }, data: { name: swapped(row.name, p.name, to), description: swapped(row.description, p.description, to) } });
  }
  for (const row of await db.applicationQuestion.findMany()) {
    const q = QUESTIONS.find((x) => swapped(row.label, x.label, to));
    if (q) await db.applicationQuestion.update({ where: { id: row.id }, data: { label: swapped(row.label, q.label, to), placeholder: swapped(row.placeholder, q.placeholder, to) } });
  }
  const docs = await db.documentCategory.findMany();
  for (const row of docs) {
    const name = DOC_CATEGORIES.map((d) => swapped(row.name, d, to)).find(Boolean);
    if (name && !docs.some((d) => d.name === name)) await db.documentCategory.update({ where: { id: row.id }, data: { name } });
  }
  const roles = await db.role.findMany({ select: { id: true, name: true } });
  for (const row of roles) {
    const name = DEFAULT_ROLES.map((r) => swapped(row.name, r.name, to)).find(Boolean);
    if (name && !roles.some((r) => r.name === name)) await db.role.update({ where: { id: row.id }, data: { name } });
  }
}
