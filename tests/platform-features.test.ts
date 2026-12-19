import { describe, expect, it } from "vitest";
import { GUILD_FEATURE_KEYS, isGuildFeatureKey, parseGuildFeatures } from "@/lib/platform-features";
import { PERMISSIONS } from "@/lib/permissions";

describe("Freischaltungen pro Server", () => {
  it("liest nur bekannte, eingeschaltete Bereiche", () => {
    expect(parseGuildFeatures({ customBot: true })).toEqual({ customBot: true });
    expect(parseGuildFeatures({ customBot: false })).toEqual({});
    expect(parseGuildFeatures({ customBot: "true", unbekannt: true })).toEqual({});
  });

  it("ist robust gegen leere oder falsche Werte", () => {
    for (const raw of [null, undefined, "x", 1, [], [true]]) expect(parseGuildFeatures(raw)).toEqual({});
  });

  it("kennt „Eigener Bot“ als Bereich", () => {
    expect(GUILD_FEATURE_KEYS).toContain("customBot");
    expect(isGuildFeatureKey("customBot")).toBe(true);
    expect(isGuildFeatureKey("toString")).toBe(false);
  });

  it("hat ein eigenes Team-Recht", () => {
    expect(PERMISSIONS["platform.manage"].group).toBe("Plattform");
  });
});
