import { describe, expect, it } from "vitest";
import { parseSocialApps, socialRedirectUri } from "@/lib/server/social-apps";

describe("Social-Zugänge", () => {
  it("liest nur vollständige Einträge bekannter Plattformen", () => {
    const apps = parseSocialApps({
      twitch: { id: "abc123", secretEnc: "enc", updatedAt: "2026-12-20" },
      tiktok: { id: "x" },
      facebook: { id: "y", secretEnc: "z" },
    });
    expect(Object.keys(apps)).toEqual(["twitch"]);
    expect(parseSocialApps(null)).toEqual({});
    expect(parseSocialApps([1, 2])).toEqual({});
  });
  it("baut die Rücksprung-Adressen", () => {
    expect(socialRedirectUri("instagram", "https://qwickdesk.de/")).toBe("https://qwickdesk.de/api/social/instagram/callback");
    expect(socialRedirectUri("tiktok", "https://qwickdesk.de")).toBe("https://qwickdesk.de/api/social/tiktok/callback");
  });
});
