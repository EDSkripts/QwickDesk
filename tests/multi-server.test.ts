import { describe, expect, it } from "vitest";
import { canManageGuild } from "@/lib/discord-guilds";
import { BOT_INVITE_PERMISSIONS, guildIconUrl, inviteUrl } from "@/lib/discord-guilds";

describe("Mehr-Server-Betrieb", () => {
  it("erkennt Verwaltungsrechte", () => {
    expect(canManageGuild("0", true)).toBe(true); // Inhaber
    expect(canManageGuild("8", false)).toBe(true); // Administrator
    expect(canManageGuild("32", false)).toBe(true); // Server verwalten
    expect(canManageGuild("2147483647", false)).toBe(true);
    expect(canManageGuild("1024", false)).toBe(false); // nur Kanal ansehen
    expect(canManageGuild(undefined, false)).toBe(false);
  });

  it("baut den Einladungslink für einen festen Server", () => {
    const u = new URL(inviteUrl("123456789012345678", "987654321098765432"));
    expect(u.hostname).toBe("discord.com");
    expect(u.searchParams.get("scope")).toBe("bot applications.commands");
    expect(u.searchParams.get("guild_id")).toBe("987654321098765432");
    expect(u.searchParams.get("disable_guild_select")).toBe("true");
    expect(u.searchParams.get("permissions")).toBe(BOT_INVITE_PERMISSIONS);
    // keine Administrator-Rechte
    expect(BigInt(BOT_INVITE_PERMISSIONS) & BigInt(8)).toBe(BigInt(0));
  });

  it("Server-Icon nur mit Hash", () => {
    expect(guildIconUrl("1", null)).toBeNull();
    expect(guildIconUrl("1", "a_abc")).toContain(".gif");
    expect(guildIconUrl("1", "abc")).toContain(".png");
  });
});

describe("Datenbank-Weiche pro Server", async () => {
  const { currentTenant, tenantDbName, withTenant, isGuildId } = await import("@/lib/server/db");

  it("nur gültige Server-IDs werden zu Datenbanknamen", () => {
    expect(tenantDbName("123456789012345678")).toBe("mb_123456789012345678");
    expect(() => tenantDbName("1; DROP DATABASE x")).toThrow();
    expect(() => tenantDbName("abc")).toThrow();
    expect(isGuildId("123456789012345678")).toBe(true);
    expect(isGuildId("12")).toBe(false);
  });

  it("ohne Auswahl: Hauptdatenbank; mit withTenant: nur innerhalb des Blocks", async () => {
    expect(currentTenant()).toBeNull();
    const inside = await withTenant("123456789012345678", async () => {
      await new Promise((r) => setTimeout(r, 5));
      return currentTenant();
    });
    expect(inside).toBe("123456789012345678");
    expect(currentTenant()).toBeNull();
  });
});
