import { describe, expect, it } from "vitest";
import { normalizeStationUrl, radioDeStationId } from "@/lib/radio";

describe("Radio-Sender", () => {
  it.each([
    ["https://www.radio.de/s/sunshine-live", "sunshine-live"],
    ["https://radio.de/s/sunshine-live/", "sunshine-live"],
    ["https://www.radio.net/s/1liveDiggi?foo=1", "1livediggi"],
  ])("erkennt radio.de-Sender %s", (url, id) => expect(radioDeStationId(url)).toBe(id));

  it("vereinheitlicht radio.de-Links", () => {
    expect(normalizeStationUrl("https://radio.de/s/sunshine-live")).toBe("https://www.radio.de/s/sunshine-live");
  });
  it("lässt direkte Streams zu", () => {
    expect(normalizeStationUrl("https://stream.sunshine-live.de/live/mp3-192/radio.de")).toBe("https://stream.sunshine-live.de/live/mp3-192/radio.de");
  });
  it.each(["https://www.radio.de/genre/dance", "https://youtu.be/dQw4w9WgXcQ", "ftp://x.de/a.mp3", "kein link", "javascript:alert(1)"])(
    "lehnt %s ab", (url) => expect(normalizeStationUrl(url)).toBeNull(),
  );
});
