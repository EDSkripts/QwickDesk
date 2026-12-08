import { describe, expect, it } from "vitest";
import { backoffMs, buildReportEmbed, formatReportTime } from "@/lib/server/reporting";
import { validateAnswer } from "@/lib/services/applications";
import { applicationNo, ticketNo } from "@/lib/format";

const event = {
  id: "ev1", type: "ticket_closed", category: "tickets", module: "Tickets", severity: "SUCCESS" as const, actorLabel: "Max",
  source: "WEB" as const, summary: "#0001 geschlossen", fields: [{ name: "Ticket", value: "#0001" }], result: "Erfolgreich", createdAt: new Date("2026-12-08T19:05:00Z"),
};

describe("Report-Embed", () => {
  it("enthält die Pflichtfelder im vorgegebenen Format", () => {
    const embed = buildReportEmbed(event as never);
    expect(embed.title).toBe("MAAVIM MODDING TEAM – SYSTEM REPORT");
    const names = embed.fields.map((f) => f.name);
    for (const n of ["Event", "Modul", "Benutzer", "Zeitpunkt", "Quelle", "Status"]) expect(names).toContain(n);
    expect(embed.fields.find((f) => f.name === "Zeitpunkt")!.value).toBe("08.12.2026 – 20:05 Uhr");
  });
  it("Zeitformat in Europe/Berlin", () => {
    expect(formatReportTime(new Date("2026-07-01T10:00:00Z"))).toBe("01.07.2026 – 12:00 Uhr");
  });
  it("Backoff wächst exponentiell und ist begrenzt", () => {
    expect(backoffMs(1)).toBe(30_000);
    expect(backoffMs(2)).toBe(60_000);
    expect(backoffMs(20)).toBe(60 * 60_000);
  });
});

describe("Bewerbungsformular-Validierung", () => {
  const q = (o: Partial<Parameters<typeof validateAnswer>[0]>) => ({ label: "Frage", type: "SHORT_TEXT", required: true, options: [], minLength: null, maxLength: null, ...o });
  it("Pflichtfelder", () => {
    expect(validateAnswer(q({}), "")).toMatch(/Pflichtfeld/);
    expect(validateAnswer(q({ required: false }), "")).toBeNull();
  });
  it("Länge, Zahl und Auswahl", () => {
    expect(validateAnswer(q({ minLength: 5 }), "abc")).toMatch(/mindestens/);
    expect(validateAnswer(q({ maxLength: 3 }), "abcd")).toMatch(/höchstens/);
    expect(validateAnswer(q({ type: "NUMBER" }), "zwölf")).toMatch(/Zahl/);
    expect(validateAnswer(q({ type: "NUMBER" }), "17")).toBeNull();
    expect(validateAnswer(q({ type: "SELECT", options: ["Ja", "Nein"] }), "vielleicht")).toMatch(/Optionen/);
    expect(validateAnswer(q({ type: "SELECT", options: ["Ja", "Nein"] }), "ja")).toBeNull();
  });
});

describe("Formatierung", () => {
  it("Nummern", () => {
    expect(ticketNo(7)).toBe("#0007");
    expect(applicationNo(42)).toBe("B-0042");
  });
});
