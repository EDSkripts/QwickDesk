/**
 * Farbiger Status im Namen des Ticketkanals, z. B. „🟡┃ticket-0001-enno“.
 * Kein "server-only" – wird vom Bot-Prozess importiert.
 */
export type TicketChannelStatus = "OPEN" | "IN_PROGRESS" | "WAITING" | "CLOSED" | "ARCHIVED";

export const TICKET_STATUS_EMOJI: Record<TicketChannelStatus, string> = {
  OPEN: "🟢", // neu – wartet auf das Team
  IN_PROGRESS: "🟡", // Kunde hat geantwortet – Team ist dran
  WAITING: "🔵", // Team hat geantwortet – wartet auf den Kunden
  CLOSED: "🔴", // geschlossen
  ARCHIVED: "⚫",
};

export const TICKET_STATUS_LEGEND = "🟢 Neu · 🟡 Team ist dran · 🔵 Wartet auf Kunden · 🔴 Geschlossen";

const SEP = "┃";
const PREFIX = new RegExp(`^(?:${Object.values(TICKET_STATUS_EMOJI).join("|")})\\s*[${SEP}|-]?\\s*`, "u");

/** Kanalname ohne Status-Präfix und ohne „ticket-“/„closed-“. */
export function ticketChannelBase(name: string) {
  return name.replace(PREFIX, "").replace(/^(ticket|closed)-/, "");
}

/** Gewünschter Kanalname für einen Status, ausgehend vom aktuellen Namen. */
export function ticketChannelName(currentName: string, status: TicketChannelStatus) {
  const kind = status === "CLOSED" || status === "ARCHIVED" ? "closed" : "ticket";
  return `${TICKET_STATUS_EMOJI[status]}${SEP}${kind}-${ticketChannelBase(currentName)}`.slice(0, 100);
}

/**
 * Discord erlaubt nur 2 Umbenennungen pro Kanal in 10 Minuten.
 * Gibt zurück, ob jetzt umbenannt werden darf, und merkt sich den Zeitpunkt.
 */
export function createRenameLimiter(max = 2, windowMs = 10 * 60_000) {
  const log = new Map<string, number[]>();
  return {
    tryTake(channelId: string, now = Date.now()) {
      const recent = (log.get(channelId) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= max) { log.set(channelId, recent); return false; }
      recent.push(now);
      log.set(channelId, recent);
      return true;
    },
  };
}
