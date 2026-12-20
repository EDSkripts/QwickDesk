import { describe, expect, it } from "vitest";
import {
  bannerMaintenance, buildMaintenanceEmbed, maintenanceFingerprint, maintenancePhase, openMaintenances, parseMaintenances, type Maintenance,
} from "@/lib/status/maintenance";

const H = 3600_000;
const NOW = Date.parse("2026-12-20T12:00:00Z");
const mk = (startH: number, endH: number, extra: Partial<Maintenance> = {}): Maintenance => ({
  id: `m${startH}`, title: "Datenbank-Update", message: "Kurze Pause", services: ["database"],
  startsAt: new Date(NOW + startH * H).toISOString(), endsAt: new Date(NOW + endH * H).toISOString(),
  createdAt: new Date(NOW - H).toISOString(), canceledAt: null, completedAt: null, ...extra,
});

describe("Wartungsarbeiten", () => {
  it("bestimmt die Phase", () => {
    expect(maintenancePhase(mk(2, 4), NOW)).toBe("scheduled");
    expect(maintenancePhase(mk(-1, 1), NOW)).toBe("active");
    expect(maintenancePhase(mk(-3, -1), NOW)).toBe("completed");
    expect(maintenancePhase(mk(-1, 1, { completedAt: new Date(NOW).toISOString() }), NOW)).toBe("completed");
    expect(maintenancePhase(mk(2, 4, { canceledAt: new Date(NOW).toISOString() }), NOW)).toBe("canceled");
  });

  it("zeigt den Hinweis nur bei laufender oder bald beginnender Wartung", () => {
    expect(bannerMaintenance([mk(100, 102)], NOW)).toBeNull();
    expect(bannerMaintenance([mk(48, 50)], NOW)?.id).toBe("m48");
    expect(bannerMaintenance([mk(48, 50), mk(-1, 1)], NOW)?.id).toBe("m-1");
    expect(bannerMaintenance([mk(-5, -2)], NOW)).toBeNull();
  });

  it("sortiert offene Wartungen nach Beginn", () => {
    expect(openMaintenances([mk(10, 12), mk(3, 4), mk(-4, -3)], NOW).map((m) => m.id)).toEqual(["m3", "m10"]);
  });

  it("liest gespeicherte Daten robust", () => {
    expect(parseMaintenances(null)).toEqual([]);
    expect(parseMaintenances([{ id: "x" }, "quatsch", { ...mk(1, 2), services: ["database", "erfunden"] }])).toHaveLength(1);
    expect(parseMaintenances([{ ...mk(1, 2), services: ["database", "erfunden"] }])[0].services).toEqual(["database"]);
  });

  it("baut eine Discord-Einbettung und erkennt Änderungen", () => {
    const m = mk(2, 4);
    const e = buildMaintenanceEmbed(m, NOW);
    expect(e.title).toContain("Datenbank-Update");
    expect(e.fields.find((f) => f.name === "Status")?.value).toBe("Geplant");
    expect(e.fields.find((f) => f.name === "Betroffen")?.value).toBe("Datenbank");
    expect(maintenanceFingerprint(m, NOW)).toBe(maintenanceFingerprint(m, NOW + H));
    expect(maintenanceFingerprint(m, NOW)).not.toBe(maintenanceFingerprint(m, NOW + 3 * H));
  });
});
