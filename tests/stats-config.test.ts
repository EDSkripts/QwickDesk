import { describe, expect, it } from "vitest";
import { STAT_PLACEHOLDERS, STAT_PRESETS, fillTemplate, statsChannelsSchema } from "@/lib/bot/modules";

describe("Statistik-Kanäle", () => {
  it("jede Standard-Vorlage nutzt einen bekannten Platzhalter", () => {
    for (const p of STAT_PRESETS) expect(STAT_PLACEHOLDERS).toContain(p.key);
    expect(fillTemplate("🟢 Online: {online}", { online: "1.234" })).toBe("🟢 Online: 1.234");
  });
  const rc = (roleId: string) => ({ id: roleId, channelId: "123456789012345678", roleId, template: "{role}: {count}" });
  it("erlaubt höchstens 8 Rollenzähler und nur einen pro Rolle", () => {
    expect(statsChannelsSchema.safeParse({ roleCounters: [rc("111111111111111111"), rc("222222222222222222")] }).success).toBe(true);
    expect(statsChannelsSchema.safeParse({ roleCounters: [rc("111111111111111111"), rc("111111111111111111")] }).success).toBe(false);
    const nine = Array.from({ length: 9 }, (_, i) => rc(String(100000000000000000 + i * 1000)));
    expect(statsChannelsSchema.safeParse({ roleCounters: nine }).success).toBe(false);
  });
  it("alte Einstellungen ohne Rollenzähler bleiben gültig", () => {
    expect(statsChannelsSchema.parse({ channels: [] }).roleCounters).toEqual([]);
  });
});
