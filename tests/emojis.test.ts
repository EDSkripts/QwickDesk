import { describe, expect, it } from "vitest";
import { ALL_EMOJIS, insertAt, searchEmojis } from "@/lib/emojis";

describe("Emojis", () => {
  it("hat keine doppelten Einträge", () => {
    const list = ALL_EMOJIS.map((x) => x.e);
    expect(new Set(list).size).toBe(list.length);
  });
  it("findet über deutsche Begriffe", () => {
    expect(searchEmojis("danke").map((x) => x.e)).toContain("🙏");
    expect(searchEmojis("haken").map((x) => x.e)).toContain("✅");
    expect(searchEmojis("party").map((x) => x.e)).toContain("🎉");
    expect(searchEmojis("")).toEqual([]);
  });
  it("fügt an der Cursor-Position ein und ersetzt eine Markierung", () => {
    expect(insertAt("Hallo Welt", "👋", 5, 5)).toEqual({ text: "Hallo👋 Welt", cursor: 7 });
    expect(insertAt("Hallo Welt", "🌍", 6, 10)).toEqual({ text: "Hallo 🌍", cursor: 8 });
    expect(insertAt("abc", "✅", 99, 99)).toEqual({ text: "abc✅", cursor: 4 });
  });
  it("hält die Höchstlänge ein", () => {
    expect(insertAt("x".repeat(4000), "🎉", 0, 0).text).toHaveLength(4000);
  });
});
