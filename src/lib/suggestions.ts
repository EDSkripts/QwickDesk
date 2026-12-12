/** Gemeinsame Texte und Farben für Vorschläge – genutzt von Dashboard und Bot. */
export const SUGGESTION_STATUS = {
  OPEN: { label: "Offen", emoji: "🗳️", color: 0xe6e6e6, text: "Abstimmung läuft" },
  REVIEW: { label: "In Prüfung", emoji: "🔍", color: 0xf59e0b, text: "Das Team prüft den Vorschlag" },
  PLANNED: { label: "Geplant", emoji: "🗓️", color: 0x60a5fa, text: "Steht auf der Planung" },
  ACCEPTED: { label: "Angenommen", emoji: "✅", color: 0x22c55e, text: "Wird umgesetzt" },
  REJECTED: { label: "Abgelehnt", emoji: "❌", color: 0xef4444, text: "Wird nicht umgesetzt" },
  DONE: { label: "Umgesetzt", emoji: "🎉", color: 0xa855f7, text: "Ist umgesetzt" },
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
