/** Wann darf die KI in einem Ticket antworten? Reine Funktion, damit testbar. */
export type TicketAiState = {
  status: string;
  assigneeId: string | null;
  categoryId: string;
  /** Nachrichten des Teams (ohne System-Hinweise) */
  staffMessages: number;
  /** Bisherige KI-Antworten in diesem Ticket */
  aiReplies: number;
};

export function ticketAiBlockReason(t: TicketAiState, c: { ticketReply: boolean; ticketCategoryIds: string[]; ticketMaxReplies: number }): string | null {
  if (!c.ticketReply) return "aus";
  if (!["OPEN", "IN_PROGRESS", "WAITING"].includes(t.status)) return "geschlossen";
  if (c.ticketCategoryIds.length && !c.ticketCategoryIds.includes(t.categoryId)) return "kategorie";
  // Sobald das Team übernommen oder geantwortet hat, hält sich die KI raus
  if (t.assigneeId || t.staffMessages > 0) return "team";
  if (t.aiReplies >= c.ticketMaxReplies) return "limit";
  return null;
}
