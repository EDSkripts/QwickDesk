import { describe, expect, it } from "vitest";
import {
  AUTO_INCIDENT_AFTER, STALE_MS, barLevel, berlinDay, effectiveState, formatUptime, lastDays, nextStreak, overallStatus, uptimeOver, uptimePercent,
} from "@/lib/status/services";

describe("Statusseite", () => {
  it("rechnet die Verfügbarkeit (eingeschränkt zählt halb)", () => {
    expect(uptimePercent({ okCount: 1440, degradedCount: 0, downCount: 0 })).toBe(100);
    expect(uptimePercent({ okCount: 2, degradedCount: 2, downCount: 0 })).toBe(75);
    expect(uptimePercent({ okCount: 0, degradedCount: 0, downCount: 0 })).toBeNull();
    expect(uptimePercent(undefined)).toBeNull();
    expect(uptimeOver([{ okCount: 9, degradedCount: 0, downCount: 1 }, undefined, { okCount: 10, degradedCount: 0, downCount: 0 }])).toBe(95);
  });

  it("färbt Tagesbalken nach Verfügbarkeit", () => {
    expect(barLevel(100)).toBe("ok");
    expect(barLevel(99.5)).toBe("minor");
    expect(barLevel(96)).toBe("major");
    expect(barLevel(50)).toBe("down");
    expect(barLevel(null)).toBe("none");
  });

  it("formatiert Prozentwerte ohne aufzurunden", () => {
    expect(formatUptime(100)).toBe("100 %");
    expect(formatUptime(99.999)).toBe("100 %");
    expect(formatUptime(99.987)).toBe("99,98 %");
    expect(formatUptime(null)).toBe("–");
  });

  it("bestimmt den Gesamtstatus", () => {
    expect(overallStatus(["ok", "ok"], []).level).toBe("ok");
    expect(overallStatus(["ok", "degraded"], []).level).toBe("degraded");
    expect(overallStatus(["ok", "down"], []).label).toBe("Teilweise Störung");
    expect(overallStatus(["down", "down"], []).label).toBe("Schwere Störung");
    expect(overallStatus(["ok"], ["MAINTENANCE"]).level).toBe("maintenance");
    expect(overallStatus(["ok"], ["MINOR", "MAINTENANCE"]).level).toBe("degraded");
    expect(overallStatus(["ok"], ["CRITICAL"]).label).toBe("Schwere Störung");
  });

  it("wertet veraltete Messungen als „Keine Daten“", () => {
    const now = new Date("2026-12-19T12:00:00Z");
    expect(effectiveState({ state: "ok", checkedAt: new Date(now.getTime() - 30_000).toISOString() }, now)).toBe("ok");
    expect(effectiveState({ state: "ok", checkedAt: new Date(now.getTime() - STALE_MS - 1).toISOString() }, now)).toBe("unknown");
    expect(effectiveState(undefined, now)).toBe("unknown");
  });

  it("legt automatische Störungen erst nach mehreren Fehlschlägen an und beendet sie wieder", () => {
    let streak = 0;
    const opened: number[] = [];
    for (let i = 1; i <= 5; i++) {
      const r = nextStreak(streak, "down");
      streak = r.failStreak;
      if (r.openAuto) opened.push(i);
    }
    expect(opened).toEqual([AUTO_INCIDENT_AFTER]); // nur einmal
    expect(nextStreak(streak, "ok")).toEqual({ failStreak: 0, openAuto: false, closeAuto: true });
    // kurzer Aussetzer unter der Schwelle → keine Störung, nichts zu beenden
    expect(nextStreak(1, "ok").closeAuto).toBe(false);
  });

  it("nutzt Kalendertage in Berlin", () => {
    expect(berlinDay(new Date("2026-12-19T23:30:00Z"))).toBe("2026-12-20");
    const days = lastDays(new Date("2026-12-19T12:00:00Z"), 90);
    expect(days).toHaveLength(90);
    expect(days.at(-1)).toBe("2026-12-19");
    expect(days[0]).toBe("2026-09-21");
  });
});
