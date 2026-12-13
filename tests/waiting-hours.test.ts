import { describe, expect, it } from "vitest";
import { activePlaylist, waitingRoomHours, waitingRoomStatus } from "@/lib/bot/waiting-hours";
import { defaultSupportHours } from "@/lib/support-hours";

// Montag, 14.12.2026 – 10:00 bzw. 18:00 Uhr deutscher Zeit (UTC+1)
const mon10 = new Date("2026-12-14T09:00:00Z");
const mon18 = new Date("2026-12-14T17:00:00Z");
const days = defaultSupportHours(); // Mo–Fr 16–22

describe("Warteraum-Öffnungszeiten", () => {
  it("ohne Zeiten immer geöffnet", () => {
    expect(waitingRoomHours("off", days, null)).toBeNull();
    expect(waitingRoomStatus(null, mon10)).toEqual({ open: true, limited: false, next: null });
  });
  it("übernimmt Ticket-Supportzeiten nur, wenn dort eingeschaltet", () => {
    expect(waitingRoomHours("tickets", days, { supportHoursEnabled: false, supportHours: days })).toBeNull();
    expect(waitingRoomHours("tickets", days, { supportHoursEnabled: true, supportHours: days })).toHaveLength(7);
  });
  it("erkennt geöffnet/geschlossen mit nächster Öffnung", () => {
    expect(waitingRoomStatus(days, mon18).open).toBe(true);
    const closed = waitingRoomStatus(days, mon10);
    expect(closed.open).toBe(false);
    expect(closed.next).toBe("heute um 16:00 Uhr");
  });
  it("wählt die passende Playlist", () => {
    expect(activePlaylist(true, ["a"], ["b"])).toEqual(["a"]);
    expect(activePlaylist(false, ["a"], ["b"])).toEqual(["b"]);
    expect(activePlaylist(false, ["a"], [])).toEqual(["a"]);
  });
});
