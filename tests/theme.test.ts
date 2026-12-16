import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, parseTheme, readableOn, themeVars } from "@/lib/theme";

describe("theme", () => {
  it("fällt bei ungültigen Werten auf Weiß zurück", () => {
    expect(parseTheme(null)).toEqual(DEFAULT_THEME);
    expect(parseTheme({ from: "red", to: "#000000", angle: 10 })).toEqual(DEFAULT_THEME);
    expect(parseTheme({ from: "#000000", to: "#ffffff", angle: 999 })).toEqual(DEFAULT_THEME);
  });
  it("wählt lesbare Schriftfarbe", () => {
    expect(readableOn({ from: "#ffffff", to: "#dddddd", angle: 0 })).toBe("#000000");
    expect(readableOn({ from: "#1d4ed8", to: "#312e81", angle: 0 })).toBe("#ffffff");
  });
  it("erzeugt CSS-Variablen", () => {
    const v = themeVars({ from: "#5eead4", to: "#a78bfa", angle: 135 });
    expect(v["--accent-angle"]).toBe("135deg");
    expect(v["--accent-glow"]).toBe("94 234 212");
  });
});
