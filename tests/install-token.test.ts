import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

beforeAll(() => {
  process.env.APP_ENCRYPTION_KEY ??= Buffer.alloc(32, 1).toString("base64");
});

describe("Installations-Token (QR-Code)", async () => {
  const { createInstallToken, verifyInstallToken, INSTALL_TOKEN_TTL_S } = await import("@/lib/server/install-token");
  const uid = "cmabc1234567890xyz";

  it("gültiger Token liefert die User-ID", () => {
    expect(verifyInstallToken(createInstallToken(uid))).toBe(uid);
  });

  it("abgelaufener Token wird abgelehnt", () => {
    const t = createInstallToken(uid, Date.now() - (INSTALL_TOKEN_TTL_S + 5) * 1000);
    expect(verifyInstallToken(t)).toBeNull();
  });

  it("veränderter Token wird abgelehnt", () => {
    const [exp, , sig] = createInstallToken(uid).split(".");
    expect(verifyInstallToken(`${exp}.cmother1234567890xy.${sig}`)).toBeNull();
    expect(verifyInstallToken(`${Number(exp) + 9999}.${uid}.${sig}`)).toBeNull();
  });

  it("ungültige Formate werden abgelehnt", () => {
    for (const t of [null, "", "a.b", "x.y.z", "1234567890.../..", "9".repeat(300)]) expect(verifyInstallToken(t)).toBeNull();
  });
});
