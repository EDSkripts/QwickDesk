import { describe, expect, it } from "vitest";
import { captionTitle, isExternalFeed, isTokenPlatform, normalizeHandle, parseInstagramMedia, parseTikTokVideos, tiktokRedirectUri } from "@/lib/bot/social-platforms";
import { newSince } from "@/lib/bot/feeds";

describe("Social-Media: Instagram & TikTok", () => {
  it("erkennt Plattformen mit Zugangsschlüssel", () => {
    expect(isTokenPlatform("INSTAGRAM")).toBe(true);
    expect(isTokenPlatform("TIKTOK")).toBe(true);
    expect(isTokenPlatform("YOUTUBE")).toBe(false);
  });

  it("normalisiert Benutzernamen aus Name, @Name und Profil-Link", () => {
    expect(normalizeHandle("INSTAGRAM", "Maavim.Modding")).toBe("maavim.modding");
    expect(normalizeHandle("INSTAGRAM", "https://www.instagram.com/maavimmodding/")).toBe("maavimmodding");
    expect(normalizeHandle("TIKTOK", "@MaavimModding")).toBe("maavimmodding");
    expect(normalizeHandle("TIKTOK", "https://www.tiktok.com/@maavim_modding?lang=de")).toBe("maavim_modding");
    expect(normalizeHandle("TIKTOK", "a")).toBeNull();
    expect(normalizeHandle("INSTAGRAM", "nicht erlaubt!")).toBeNull();
    expect(normalizeHandle("INSTAGRAM", "https://example.com/feed.xml")).toBeNull();
  });

  it("unterscheidet externe Feed-URLs von Profil-Links", () => {
    expect(isExternalFeed("INSTAGRAM", "https://rss.app/feeds/abc.xml")).toBe(true);
    expect(isExternalFeed("INSTAGRAM", "https://www.instagram.com/maavimmodding")).toBe(false);
    expect(isExternalFeed("TIKTOK", "@maavimmodding")).toBe(false);
  });

  it("kürzt Bildunterschriften auf eine Titelzeile", () => {
    expect(captionTitle("\n  Neues Mod-Update!\nMehr im Link", "x")).toBe("Neues Mod-Update!");
    expect(captionTitle("", "Neuer Beitrag")).toBe("Neuer Beitrag");
    expect(captionTitle("a".repeat(200), "x")).toHaveLength(118);
  });

  it("liest Instagram-Medien, neueste zuerst", () => {
    const items = parseInstagramMedia({ data: [
      { id: "1", caption: "Alt", permalink: "https://instagram.com/p/1", username: "maavim", timestamp: "2026-12-01T10:00:00+0000" },
      { id: "2", caption: "Neu\nText", permalink: "https://instagram.com/p/2", username: "maavim", timestamp: "2026-12-10T10:00:00+0000" },
      { id: "3" },
    ] }, "fallback");
    expect(items.map((i) => i.id)).toEqual(["2", "1"]);
    expect(items[0]).toMatchObject({ title: "Neu", url: "https://instagram.com/p/2", author: "maavim" });
    expect(newSince(items, "1").map((i) => i.id)).toEqual(["2"]);
  });

  it("liest TikTok-Videos und meldet API-Fehler", () => {
    const items = parseTikTokVideos({ data: { videos: [
      { id: "10", title: "", video_description: "Beschreibung", create_time: 100 },
      { id: "11", title: "Neuestes", share_url: "https://www.tiktok.com/@m/video/11", create_time: 200 },
    ] }, error: { code: "ok" } }, "maavim");
    expect(items.map((i) => i.id)).toEqual(["11", "10"]);
    expect(items[1]).toMatchObject({ title: "Beschreibung", url: "https://www.tiktok.com/@maavim/video/10" });
    expect(() => parseTikTokVideos({ error: { code: "access_token_invalid", message: "Token ungültig" } }, "m")).toThrow(/Token ungültig/);
  });

  it("baut die TikTok-Redirect-URI aus APP_URL", () => {
    expect(tiktokRedirectUri("https://maavim-modding-team.de/")).toBe("https://maavim-modding-team.de/api/social/tiktok/callback");
  });
});
