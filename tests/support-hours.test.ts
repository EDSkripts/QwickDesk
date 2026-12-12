import { describe, expect, it } from "vitest";
import { defaultSupportHours, isSupportOpen, nextOpening, parseSupportHours, scheduleLines, supportStatus, type SupportDay } from "@/lib/support-hours";
import { buildTicketPanel } from "@/lib/bot/ticket-panel";

// Mittwoch, 16.12.2026 – Berlin ist im Winter UTC+1
const berlin = (iso: string) => new Date(`${iso}+01:00`);
const week = (d: SupportDay): SupportDay[] => Array.from({ length: 7 }, () => ({ ...d }));

describe("Supportzeiten", () => {
  it("erkennt offen/geschlossen in deutscher Zeit", () => {
    const days = week({ open: true, from: "16:00", to: "22:00" });
    expect(isSupportOpen(days, berlin("2026-12-16T15:59"))).toBe(false);
    expect(isSupportOpen(days, berlin("2026-12-16T16:00"))).toBe(true);
    expect(isSupportOpen(days, berlin("2026-12-16T21:59"))).toBe(true);
    expect(isSupportOpen(days, berlin("2026-12-16T22:00"))).toBe(false);
  });

  it("unterstützt Zeiten über Mitternacht", () => {
    const days = week({ open: false, from: "00:00", to: "00:00" });
    days[2] = { open: true, from: "20:00", to: "02:00" }; // Mittwoch
    expect(isSupportOpen(days, berlin("2026-12-16T23:30"))).toBe(true);
    expect(isSupportOpen(days, berlin("2026-12-17T01:30"))).toBe(true); // Donnerstag früh
    expect(isSupportOpen(days, berlin("2026-12-17T02:30"))).toBe(false);
  });

  it("nennt die nächste Öffnungszeit", () => {
    const days = defaultSupportHours(); // Mo–Fr 16–22, Sa–So 12–22
    expect(nextOpening(days, berlin("2026-12-16T10:00"))).toBe("heute um 16:00 Uhr");
    expect(nextOpening(days, berlin("2026-12-16T23:00"))).toBe("morgen um 16:00 Uhr");
    expect(nextOpening(days, berlin("2026-12-18T23:00"))).toBe("morgen um 12:00 Uhr"); // Freitag → Samstag
    days[5] = { ...days[5], open: false };
    expect(nextOpening(days, berlin("2026-12-18T23:00"))).toBe("Sonntag um 12:00 Uhr");
  });

  it("fasst gleiche Tage zusammen und fällt bei kaputten Daten auf Standard zurück", () => {
    const days = defaultSupportHours();
    days[6] = { open: false, from: "12:00", to: "22:00" };
    expect(scheduleLines(days)).toEqual(["Mo–Fr · 16:00–22:00 Uhr", "Sa · 12:00–22:00 Uhr", "So · geschlossen"]);
    expect(parseSupportHours({ kaputt: true })).toHaveLength(7);
  });

  it("zeigt Status und Zeiten im Ticket-Panel", () => {
    const base = { panelTitle: "Support", panelDescription: "", panelColor: "#e6e6e6", panelRules: "", panelSignature: "", panelShowLoad: false, panelLoadText: "", panelShowLogo: true };
    const s = { ...base, supportHoursEnabled: true, supportHours: defaultSupportHours(), supportOutsideMode: "block", supportOutsideText: "" };
    const json = (now: Date) => JSON.stringify(buildTicketPanel(s, [], { serverName: "X", interactive: false, hasBanner: false, now }));
    expect(json(berlin("2026-12-16T17:00"))).toContain("Jetzt erreichbar");
    const closed = json(berlin("2026-12-16T23:00"));
    expect(closed).toContain("wieder morgen um 16:00 Uhr");
    expect(closed).toContain("keine neuen Tickets");
    expect(JSON.stringify(buildTicketPanel({ ...s, supportHoursEnabled: false }, [], { serverName: "X", interactive: false, hasBanner: false }))).not.toContain("Supportzeiten");
    expect(supportStatus({ ...s, supportHoursEnabled: false })).toBeNull();
  });
});
