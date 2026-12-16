import { describe, expect, it } from "vitest";
import { parseQuickEvent } from "@/lib/quick-event";

// Mittwoch, 16.12.2026, 10:00
const now = new Date(2026, 11, 16, 10, 0);
const hm = (d: Date) => `${d.getDate()}.${d.getMonth() + 1}. ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;

describe("parseQuickEvent", () => {
  it("erkennt morgen + Uhrzeit", () => {
    const e = parseQuickEvent("Meeting mit Pam morgen 15:30", now)!;
    expect(e.title).toBe("Meeting mit Pam");
    expect(hm(e.start)).toBe("17.12. 15:30");
    expect(hm(e.end)).toBe("17.12. 16:30");
    expect(e.allDay).toBe(false);
  });
  it("erkennt Wochentag, „Uhr“ und Dauer", () => {
    const e = parseQuickEvent("Zahnarzt Fr 9 Uhr 30 min", now)!;
    expect(e.title).toBe("Zahnarzt");
    expect(hm(e.start)).toBe("18.12. 9:00");
    expect(hm(e.end)).toBe("18.12. 9:30");
  });
  it("erkennt Datum, Spanne und Ticket", () => {
    const e = parseQuickEvent("Support-Call 18.12. 14-15 Uhr #12", now)!;
    expect(e.title).toBe("Support-Call");
    expect(hm(e.start)).toBe("18.12. 14:00");
    expect(hm(e.end)).toBe("18.12. 15:00");
    expect(e.ticketNumber).toBe(12);
  });
  it("ohne Uhrzeit ganztägig", () => {
    const e = parseQuickEvent("Geburtstag Mama 20.1.", now)!;
    expect(e.allDay).toBe(true);
    expect(e.start.getFullYear()).toBe(2027);
    expect(e.title).toBe("Geburtstag Mama");
  });
  it("lehnt ungültige Zeiten ab", () => {
    expect(parseQuickEvent("Test 25:00", now)).toBeNull();
    expect(parseQuickEvent("x", now)).toBeNull();
  });
});
