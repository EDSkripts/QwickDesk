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
