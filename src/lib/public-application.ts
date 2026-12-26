import { z } from "zod";
import { t } from "@/lib/i18n";

/**
 * Prüfregeln für die öffentliche Bewerbung (/bewerben).
 * Reine Logik ohne Datenbank – testbar und von der Server-Action genutzt.
 */
export const DISCORD_NAME = /^(?:[a-z0-9_.]{2,32}|[^\s#@:`]{2,32}#\d{4})$/i;
/** Discord-ID (Snowflake): 17–20 Ziffern */
export const DISCORD_ID = /^\d{17,20}$/;

export const publicApplicationSchema = z.object({
  positionId: z.string().min(1, "Bitte eine Position wählen.").max(40),
  discordId: z.string().trim().transform((s) => s.replace(/[<@!>\s]/g, "")).pipe(z.string().regex(DISCORD_ID, "Bitte gib deine Discord-ID ein – sie besteht aus 17 bis 20 Ziffern (nicht dein Benutzername).")),
  consent: z.literal(true, { error: "Bitte stimme der Verarbeitung deiner Angaben zu." }),
  /** Honeypot: für Menschen unsichtbar – ist es ausgefüllt, war es ein Bot. */
  website: z.string().max(0).optional().or(z.literal("")),
});

export type PublicApplicationInput = z.infer<typeof publicApplicationSchema>;

/** Antworten aus dem Formular lesen (Felder „q_<FrageId>“), auf 4000 Zeichen begrenzt. */
export function answersFromForm(entries: Iterable<[string, FormDataEntryValue]>) {
  const out: Record<string, string> = {};
  for (const [k, v] of entries) if (k.startsWith("q_") && typeof v === "string") out[k.slice(2)] = v.slice(0, 4000);
  return out;
}

export function isHoneypotFilled(website: unknown) {
  return typeof website === "string" && website.trim().length > 0;
}

/** Bewerbungsnummer aus der Eingabe lesen: „B-0007“, „b0007“, „#7“ oder „7“. */
export function parseApplicationNo(input: string): number | null {
  const m = input.trim().match(/^(?:b\s*-?\s*|#)?0*(\d{1,7})$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 ? n : null;
}

export const statusLookupSchema = z.object({
  number: z.string().trim().max(20).transform((s, ctx) => {
    const n = parseApplicationNo(s);
    if (n === null) ctx.addIssue({ code: "custom", message: t("Bitte gib deine Bewerbungsnummer ein, z. B. B-0001.") });
    return n ?? 0;
  }),
  /** Discord-ID oder Discord-Benutzername */
  discord: z.string().trim().transform((s) => s.replace(/^@/, "").replace(/[<@!>\s]/g, "")).pipe(z.string().regex(DISCORD_NAME, "Bitte gib deine Discord-ID oder deinen Discord-Namen ein.")),
});

/** Schritte, die der Bewerber sieht – interne Details (Notizen, Bewertungen, Begründungen) bleiben verborgen. */
export const PUBLIC_STATUS = {
  NEW: { get label() { return t("Eingegangen"); }, get text() { return t("Deine Bewerbung ist angekommen und wartet darauf, vom Team angesehen zu werden."); }, step: 0, tone: "neutral" },
  IN_REVIEW: { get label() { return t("In Prüfung"); }, get text() { return t("Das Team sieht sich deine Bewerbung gerade an."); }, step: 1, tone: "neutral" },
  INTERVIEW: { get label() { return t("Gespräch geplant"); }, get text() { return t("Wir möchten dich kennenlernen – das Team meldet sich wegen eines Gesprächs über Discord bei dir."); }, step: 2, tone: "neutral" },
  ON_HOLD: { get label() { return t("Zurückgestellt"); }, get text() { return t("Deine Bewerbung ist vorgemerkt. Wir kommen darauf zurück, sobald es passt."); }, step: 1, tone: "warning" },
  ACCEPTED: { get label() { return t("Angenommen"); }, get text() { return t("Glückwunsch – willkommen im Team! Das Team meldet sich mit den nächsten Schritten über Discord."); }, step: 3, tone: "success" },
  REJECTED: { get label() { return t("Abgelehnt"); }, get text() { return t("Leider hat es diesmal nicht geklappt. Danke für dein Interesse – du kannst dich später gern erneut bewerben."); }, step: 3, tone: "danger" },
} as const;
export type PublicStatusKey = keyof typeof PUBLIC_STATUS;

/** Anhänge in Bewerbungen: Grenzen gelten auf beiden Bewerbungsseiten und werden serverseitig geprüft. */
export const APPLY_FILES = {
  maxCount: 3,
  /** Gesamtgröße aller Anhänge einer Bewerbung (der Webserver nimmt max. 60 MB pro Anfrage an) */
  maxTotalMb: 50,
  accept: ".pdf,.png,.jpg,.jpeg,.webp,.gif,.mp4,.m4v,.webm,.mov,.mp3,.zip,.docx,.txt",
  get label() { return t("PDF, Bilder (PNG, JPG, WEBP, GIF), Videos (MP4, WEBM, MOV), MP3, ZIP, DOCX oder TXT"); },
} as const;

/** Prüft Anzahl und Gesamtgröße – die Typ-/Inhaltsprüfung erfolgt beim Speichern. */
export function checkApplyFiles(files: { size: number; name: string }[]): string | null {
  if (files.length > APPLY_FILES.maxCount) return t("Bitte höchstens {0} Dateien anhängen.", APPLY_FILES.maxCount);
  const total = files.reduce((n, f) => n + f.size, 0);
  if (total > APPLY_FILES.maxTotalMb * 1024 * 1024) return t("Deine Anhänge sind zusammen zu groß (max. {0} MB).", APPLY_FILES.maxTotalMb);
  const empty = files.find((f) => f.size === 0);
  if (empty) return t("„{0}“ ist leer.", empty.name);
  return null;
}

/** Kriterien-Zeilen: ohne Aufzählungszeichen, leere Zeilen raus. Zeilen mit „#“ sind Zwischenüberschriften. */
export function requirementLines(s: string | null | undefined) {
  return (s ?? "").split(/\r?\n/).map((l) => l.trim().replace(/^[-•*]\s+/, "")).filter(Boolean).slice(0, 80);
}

export type RequirementSection = { title: string | null; items: string[] };

/** In Abschnitte teilen: „# Überschrift“ beginnt einen neuen Abschnitt. */
export function requirementSections(lines: string[]): RequirementSection[] {
  const out: RequirementSection[] = [];
  for (const line of lines) {
    const h = line.match(/^#{1,6}\s*(.+)$/);
    if (h) out.push({ title: h[1].trim(), items: [] });
    else if (out.length) out[out.length - 1].items.push(line);
    else out.push({ title: null, items: [line] });
  }
  return out.filter((s) => s.items.length || s.title);
}
