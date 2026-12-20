import { describe, expect, it } from "vitest";
import { DEFAULT_PARTNERS, isSafeUrl, isValidLogo, parsePartners, partnerHost, partnerLogoSrc } from "@/lib/site/partners";

describe("Partner", () => {
  it("nutzt die Startpartner, solange nichts gespeichert ist", () => {
    expect(parsePartners(undefined)).toEqual(DEFAULT_PARTNERS);
    expect(DEFAULT_PARTNERS.map((p) => p.name)).toEqual(["ForgeHost", "Maavim", "Real Modding", "Partner Giveaways"]);
  });
  it("übernimmt eine leere gespeicherte Liste (alle entfernt)", () => {
    expect(parsePartners([])).toEqual([]);
  });
  it("verwirft unsichere Adressen und fremde Logo-Pfade", () => {
    const list = parsePartners([
      { id: "a", name: "Gut", url: "https://example.org", logo: "upload:2026/12/abc.webp" },
      { id: "b", name: "Böse", url: "javascript:alert(1)", logo: "/brand/partners/x.webp" },
      { id: "c", name: "Pfad", url: "https://example.org", logo: "/etc/passwd" },
    ]);
    expect(list.map((p) => p.id)).toEqual(["a"]);
    expect(list[0].enabled).toBe(true);
    expect(isSafeUrl("ftp://x")).toBe(false);
    expect(isValidLogo("upload:../../x.png")).toBe(false);
    expect(isValidLogo("upload:2026/12/a-b_c.webp")).toBe(true);
  });
  it("baut Bildadressen und Hostnamen", () => {
    expect(partnerLogoSrc({ id: "x", logo: "/brand/partners/a.webp" })).toBe("/brand/partners/a.webp");
    expect(partnerLogoSrc({ id: "x", logo: "upload:2026/12/abcdef.webp" })).toMatch(/^\/api\/public\/partner-logo\/x\?v=/);
    expect(partnerHost("https://www.forgehost.de/")).toBe("forgehost.de");
  });
});
