import { describe, expect, it } from "vitest";
import { GUILD_FEATURE_KEYS, LOCKED_MODULES, isGuildFeatureKey, isModuleUnlocked, lockedModulesFor, parseGuildFeatures } from "@/lib/platform-features";
import { MODULE_KEYS } from "@/lib/bot/modules";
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

  it("sperrt die vorgesehenen Module standardmäßig", () => {
    expect([...LOCKED_MODULES].sort()).toEqual(["ai", "applications", "customCommands", "honeypot", "polls", "reviews", "suggestions"]);
    for (const k of LOCKED_MODULES) expect(MODULE_KEYS).toContain(k);
    expect(lockedModulesFor({})).toHaveLength(LOCKED_MODULES.length);
    expect(isModuleUnlocked({}, "ai")).toBe(false);
    expect(isModuleUnlocked({}, "welcome")).toBe(true);
  });

  it("schaltet Module einzeln frei", () => {
    const f = parseGuildFeatures({ "module:ai": true, "module:polls": false, "module:quatsch": true });
    expect(f).toEqual({ "module:ai": true });
    expect(isModuleUnlocked(f, "ai")).toBe(true);
    expect(isModuleUnlocked(f, "polls")).toBe(false);
    expect(lockedModulesFor(f)).not.toContain("ai");
    expect(GUILD_FEATURE_KEYS).toContain("module:honeypot");
  });
});
