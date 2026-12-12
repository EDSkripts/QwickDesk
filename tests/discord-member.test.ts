import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/db", () => ({ db: { discordSettings: { findFirst: vi.fn(async () => ({ botTokenEnc: null, guildId: "111111111111111111" })) } } }));

const reply = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("fetchGuildMember", () => {
  beforeEach(() => { process.env.DISCORD_BOT_TOKEN = "test-token"; });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.DISCORD_BOT_TOKEN; });

  it("liefert Name und Anzeigename für Mitglieder", async () => {
    const f = reply(200, { nick: "Max (Team)", user: { id: "123456789012345678", username: "maxmuster", global_name: "Max" } });
    vi.stubGlobal("fetch", f);
    const { fetchGuildMember } = await import("@/lib/server/discord-member");
    expect(await fetchGuildMember("123456789012345678")).toEqual({ id: "123456789012345678", username: "maxmuster", displayName: "Max (Team)" });
    expect(String((f.mock.calls[0] as unknown[])[0])).toContain("/guilds/111111111111111111/members/123456789012345678");
  });

  it("gibt null zurück, wenn die ID kein Mitglied ist oder ungültig", async () => {
    vi.stubGlobal("fetch", reply(404, { code: 10007 }));
    const { fetchGuildMember } = await import("@/lib/server/discord-member");
    expect(await fetchGuildMember("123456789012345678")).toBeNull();
    expect(await fetchGuildMember("maxmuster")).toBeNull();
  });

  it("meldet Störungen statt Bewerber abzuweisen", async () => {
    vi.stubGlobal("fetch", reply(503));
    const { fetchGuildMember, DiscordCheckUnavailable } = await import("@/lib/server/discord-member");
    await expect(fetchGuildMember("123456789012345678")).rejects.toBeInstanceOf(DiscordCheckUnavailable);
  });
});
