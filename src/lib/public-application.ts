import { z } from "zod";

/**
 * Prüfregeln für die öffentliche Bewerbung (/bewerben).
 * Reine Logik ohne Datenbank – testbar und von der Server-Action genutzt.
 */
export const DISCORD_NAME = /^(?:[a-z0-9_.]{2,32}|[^\s#@:`]{2,32}#\d{4})$/i;

export const publicApplicationSchema = z.object({
  positionId: z.string().min(1, "Bitte eine Position wählen.").max(40),
  discord: z.string().trim().transform((s) => s.replace(/^@/, "")).pipe(z.string().regex(DISCORD_NAME, "Bitte gib deinen Discord-Benutzernamen an, z. B. maxmuster.")),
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
