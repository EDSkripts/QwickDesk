import { describe, expect, it } from "vitest";
import { isYouTubeEntry, normalizeYouTubeUrl } from "@/lib/youtube";

const W = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
describe("normalizeYouTubeUrl", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com/watch?v=dQw4w9WgXcQ&list=PL123&index=2",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ&feature=share",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "  https://www.youtube.com/live/dQw4w9WgXcQ  ",
  ])("erkennt %s", (url) => expect(normalizeYouTubeUrl(url)).toBe(W));

  it.each([
    "https://evil.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/playlist?list=PL123",
    "https://www.youtube.com/watch?v=kurz",
    "javascript:alert(1)",
    "kein link",
  ])("lehnt %s ab", (url) => expect(normalizeYouTubeUrl(url)).toBeNull());

  it("unterscheidet Links von Datei-IDs", () => {
    expect(isYouTubeEntry(W)).toBe(true);
    expect(isYouTubeEntry("cmxnn70u60003p4rsxjejx60y")).toBe(false);
  });
});
