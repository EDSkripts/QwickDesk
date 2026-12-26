import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { dbAvailable } from "./helpers";
import { mainDb } from "@/lib/server/db";
import { ACCESS_KEY, loadAccess, parseAccess, saveAccess, signupOpen } from "@/lib/server/access-control";

describe("Zugang", () => {
  it("ohne oder mit kaputtem Eintrag ist alles offen", () => {
    const open = { signupLocked: false, maintenance: false, message: "" };
    for (const raw of [undefined, null, "x", {}, { signupLocked: "ja", message: 5 }]) expect(parseAccess(raw)).toEqual(open);
    expect(parseAccess({ signupLocked: true })).toEqual({ ...open, signupLocked: true });
  });
});

(dbAvailable ? describe : describe.skip)("Registrierung (Datenbank)", () => {
  let before: { value: unknown } | null = null;
  beforeAll(async () => { before = await mainDb.setting.findUnique({ where: { key: ACCESS_KEY } }); vi.stubEnv("DISCORD_SIGNUP_ENABLED", "true"); });
  afterAll(async () => {
    vi.unstubAllEnvs();
    if (before) await mainDb.setting.update({ where: { key: ACCESS_KEY }, data: { value: before.value as object } });
    else await mainDb.setting.deleteMany({ where: { key: ACCESS_KEY } });
  });
  it("Sperre und Wartungsmodus schließen die Registrierung", async () => {
    const set = (v: object) => saveAccess(parseAccess(v), "test");
    await set({});
    expect(await signupOpen()).toBe(true);
    await set({ signupLocked: true });
    expect((await loadAccess()).signupLocked).toBe(true);
    expect(await signupOpen()).toBe(false);
    await set({ maintenance: true });
    expect(await signupOpen()).toBe(false);
    await set({});
    vi.stubEnv("DISCORD_SIGNUP_ENABLED", "false");
    expect(await signupOpen()).toBe(false);
  });
});
