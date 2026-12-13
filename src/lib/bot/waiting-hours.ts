/**
 * Öffnungszeiten des Support-Warteraums – reine Logik, genutzt von Bot und Dashboard.
 */
import { isSupportOpen, nextOpening, parseSupportHours, type SupportDay, type SupportHoursSettings } from "@/lib/support-hours";

export type WaitingHoursMode = "off" | "tickets" | "custom";
export const WAITING_HOURS_MODES: Record<WaitingHoursMode, string> = {
  off: "Keine Öffnungszeiten",
  tickets: "Wie Ticket-Supportzeiten",
  custom: "Eigene Zeiten",
};

/** Gültiger Wochenplan des Warteraums oder null (= immer geöffnet). */
export function waitingRoomHours(mode: WaitingHoursMode, custom: SupportDay[], ticket: Pick<SupportHoursSettings, "supportHoursEnabled" | "supportHours"> | null): SupportDay[] | null {
  if (mode === "custom") return custom;
  if (mode === "tickets" && ticket?.supportHoursEnabled) return parseSupportHours(ticket.supportHours);
  return null;
}

export function waitingRoomStatus(days: SupportDay[] | null, now = new Date()) {
  if (!days) return { open: true, limited: false, next: null as string | null };
  const open = isSupportOpen(days, now);
  return { open, limited: true, next: open ? null : nextOpening(days, now) };
}

/** Playlist passend zum Status; außerhalb der Zeiten ohne eigene Playlist → normale Playlist. */
export function activePlaylist(open: boolean, playlist: string[], closedPlaylist: string[]) {
  return !open && closedPlaylist.length ? closedPlaylist : playlist;
}
