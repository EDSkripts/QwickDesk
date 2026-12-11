/**
 * Dashboard-Antworten im Ticketkanal als normale Discord-Nachricht (keine Einbettung).
 * Kein "server-only" – wird vom Bot-Prozess importiert.
 */
export const DISCORD_MESSAGE_LIMIT = 2000;

/** Erste Zeile: fetter Name + Rolle; darunter der Text. Zu lange Texte werden auf mehrere Nachrichten verteilt. */
export function webMessageParts(authorName: string, isStaff: boolean, content: string, limit = DISCORD_MESSAGE_LIMIT): string[] {
  const name = authorName.replace(/[*_~`|\\]/g, "").trim() || "Unbekannt";
  const head = `**${name}** · ${isStaff ? "Team" : "Nutzer"}`;
  const body = content.trim();
  if (!body) return [head];
  const parts: string[] = [];
  let rest = `${head}\n${body}`;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf("\n", limit);
    if (cut < limit * 0.5) cut = rest.lastIndexOf(" ", limit);
    if (cut < limit * 0.5) cut = limit;
    parts.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}
