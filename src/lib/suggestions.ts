/** Gemeinsame Texte und Farben für Vorschläge – genutzt von Dashboard und Bot. */
import { t } from "@/lib/i18n";
export const SUGGESTION_STATUS = {
  OPEN: { get label() { return t("Offen"); }, emoji: "🗳️", color: 0x3f90ff, get text() { return t("Abstimmung läuft"); } },
  REVIEW: { get label() { return t("In Prüfung"); }, emoji: "🔍", color: 0xf59e0b, get text() { return t("Das Team prüft den Vorschlag"); } },
  PLANNED: { get label() { return t("Geplant"); }, emoji: "🗓️", color: 0x60a5fa, get text() { return t("Steht auf der Planung"); } },
  ACCEPTED: { get label() { return t("Angenommen"); }, emoji: "✅", color: 0x22c55e, get text() { return t("Wird umgesetzt"); } },
  REJECTED: { get label() { return t("Abgelehnt"); }, emoji: "❌", color: 0xef4444, get text() { return t("Wird nicht umgesetzt"); } },
  DONE: { get label() { return t("Umgesetzt"); }, emoji: "🎉", color: 0xa855f7, get text() { return t("Ist umgesetzt"); } },
} as const;
export type SuggestionStatusKey = keyof typeof SUGGESTION_STATUS;
export const SUGGESTION_STATUS_KEYS = Object.keys(SUGGESTION_STATUS) as SuggestionStatusKey[];
/** Bei diesen Status ist die Abstimmung beendet */
export const SUGGESTION_CLOSED: SuggestionStatusKey[] = ["ACCEPTED", "REJECTED", "DONE"];
export const suggestionNo = (n: number) => `#${n}`;

/** Zustimmung in Prozent (null = noch keine Stimmen) */
export function approval(up: number, down: number) {
  return up + down === 0 ? null : Math.round((up / (up + down)) * 100);
}

/** Aus einer normalen Discord-Nachricht Titel und Text gewinnen: erste Zeile = Titel. */
export function splitMessage(raw: string): { title: string; content: string } {
  const text = raw.trim();
  const [first, ...rest] = text.split(/\r?\n/);
  const firstLine = first.replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
  if (rest.join("").trim() && firstLine.length <= 100) return { title: firstLine, content: rest.join("\n").trim() };
  const title = firstLine.length > 80 ? `${firstLine.slice(0, 77).replace(/\s+\S*$/, "")} …` : firstLine;
  return { title, content: text };
}
