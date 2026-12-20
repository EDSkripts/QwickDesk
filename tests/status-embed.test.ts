import { describe, expect, it } from "vitest";
import { buildStatusEmbed, statusFingerprint, type StatusEmbedInput } from "@/lib/status/discord-embed";

const base: StatusEmbedInput = {
  overall: { level: "ok", label: "Alle Systeme betriebsbereit" },
  services: [{ key: "web", label: "Web-Dashboard", state: "ok", message: null }, { key: "database", label: "Datenbank", state: "ok", message: null }],
  open: [], lastCheck: "2026-12-20T12:00:00.000Z", stale: false, statusUrl: "https://qwickdesk.de/status",
};

describe("Status-Einbettung", () => {
  it("zeigt Gesamtstatus, Dienste und Link zur Statusseite", () => {
    const e = buildStatusEmbed(base);
    expect(e.title).toBe("🟢 Alle Systeme betriebsbereit");
    expect(e.color).toBe(0x3f90ff);
    expect(e.description).toContain("https://qwickdesk.de/status");
    expect(e.fields[0].value).toContain("🟢 **Web-Dashboard** – Betriebsbereit");
    expect(e.fields[1].value).toContain("keine Störungen");
  });
  it("listet offene Störungen mit Auswirkung und letzter Meldung", () => {
    const e = buildStatusEmbed({
      ...base, overall: { level: "major", label: "Teilweise Störung" },
      services: [{ key: "web", label: "Web-Dashboard", state: "down", message: "Nicht erreichbar" }],
      open: [{ title: "Dashboard nicht erreichbar", impact: "MAJOR", phase: "IDENTIFIED", startedAt: new Date("2026-12-20T11:00:00Z"), updates: [{ message: "Wir arbeiten daran." }] }],
    });
    expect(e.title).toBe("🔴 Teilweise Störung");
    expect(e.fields[0].value).toContain("Störung · Nicht erreichbar");
    expect(e.fields[1].name).toBe("⚠️ Dashboard nicht erreichbar");
    expect(e.fields[1].value).toContain("Größere Störung · Ursache gefunden");
    expect(e.fields[1].value).toContain("Wir arbeiten daran.");
  });
  it("zeigt veraltete Daten grau an", () => {
    const e = buildStatusEmbed({ ...base, stale: true });
    expect(e.title).toContain("nicht aktualisiert");
    expect(e.fields[0].value).toContain("⚪");
  });
  it("Fingerabdruck ändert sich nur bei echten Änderungen", () => {
    expect(statusFingerprint(base)).toBe(statusFingerprint({ ...base, lastCheck: "2026-12-20T12:05:00.000Z" }));
    expect(statusFingerprint(base)).not.toBe(statusFingerprint({ ...base, services: [{ ...base.services[0], state: "degraded" }, base.services[1]] }));
  });
});
