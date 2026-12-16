import { describe, expect, it } from "vitest";
import { autoArchiveDue, ticketPingDue } from "@/lib/ticket-ping";

// Dezember: Berlin = UTC+1
const at = (s: string) => new Date(s);
describe("ticketPingDue", () => {
  const start = at("2026-12-17T15:30:00Z"); // 16:30 Berlin
  const end = at("2026-12-17T16:30:00Z");
  it("pingt am Termintag ab 8 Uhr", () => {
    expect(ticketPingDue(start, end, at("2026-12-17T06:59:00Z"))).toBe(false); // 07:59
    expect(ticketPingDue(start, end, at("2026-12-17T07:00:00Z"))).toBe(true); // 08:00
  });
  it("nicht am Vortag und nicht nach dem Ende", () => {
    expect(ticketPingDue(start, end, at("2026-12-16T20:00:00Z"))).toBe(false);
    expect(ticketPingDue(start, end, at("2026-12-17T16:31:00Z"))).toBe(false);
  });
  it("frühe Termine: spätestens 60 Minuten vorher", () => {
    const s = at("2026-12-17T06:00:00Z"); // 07:00 Berlin
    expect(ticketPingDue(s, at("2026-12-17T07:00:00Z"), at("2026-12-17T04:30:00Z"))).toBe(false); // 05:30
    expect(ticketPingDue(s, at("2026-12-17T07:00:00Z"), at("2026-12-17T05:10:00Z"))).toBe(true); // 06:10
  });
  it("Tagesgrenze in deutscher Zeit (23:30 UTC = 00:30 Berlin am Folgetag)", () => {
    const s = at("2026-12-17T23:30:00Z"); // 18.12. 00:30 Berlin
    expect(ticketPingDue(s, at("2026-12-18T00:30:00Z"), at("2026-12-17T10:00:00Z"))).toBe(false);
  });
});

describe("autoArchiveDue", () => {
  it("nach Ablauf der Minuten, 0 = aus", () => {
    const c = at("2026-12-17T10:00:00Z");
    expect(autoArchiveDue(c, 1, at("2026-12-17T10:00:59Z"))).toBe(false);
    expect(autoArchiveDue(c, 1, at("2026-12-17T10:01:00Z"))).toBe(true);
    expect(autoArchiveDue(c, 0, at("2026-12-18T10:00:00Z"))).toBe(false);
    expect(autoArchiveDue(null, 1, at("2026-12-18T10:00:00Z"))).toBe(false);
  });
});

import { fmtBerlin } from "@/lib/ticket-ping";
describe("fmtBerlin", () => {
  it("zeigt deutsche Zeit", () => {
    expect(fmtBerlin(new Date("2026-12-17T15:30:00Z"))).toBe("17.12.2026, 16:30 Uhr");
    expect(fmtBerlin(new Date("2026-07-17T14:30:00Z"))).toBe("17.07.2026, 16:30 Uhr");
  });
});
