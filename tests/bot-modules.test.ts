import { describe, expect, it } from "vitest";
import { MODULE_KEYS, fillTemplate, parseModuleConfig } from "@/lib/bot/modules";
import { buildTicketPanel, loadIndicator } from "@/lib/bot/ticket-panel";
import { embedDataSchema, hasEmbedContent } from "@/lib/bot/embed-data";
import { CAPTCHA_ALPHABET, captchaPng, captchaSvg, randomCode } from "@/lib/bot/captcha-image";
import { fmtDuration } from "@/lib/bot/mod-types";
import { RESERVED_COMMANDS } from "@/lib/bot/reserved-commands";

describe("Modul-Konfiguration", () => {
  it("liefert für jedes Modul gültige Standardwerte, auch bei Müll in der Datenbank", () => {
    for (const k of MODULE_KEYS) {
      expect(() => parseModuleConfig(k, undefined)).not.toThrow();
      expect(() => parseModuleConfig(k, { kaputt: true, welcome: 42 })).not.toThrow();
    }
    const w = parseModuleConfig("welcome", {});
    expect(w.welcome.enabled).toBe(true);
    expect(w.goodbye.enabled).toBe(false);
  });

  it("ersetzt bekannte Platzhalter und lässt unbekannte stehen", () => {
    expect(fillTemplate("Hi {user} auf {server} – {unbekannt}", { user: "<@1>", server: "MM" })).toBe("Hi <@1> auf MM – {unbekannt}");
    expect(fillTemplate("#{memberCount}", { memberCount: 0 })).toBe("#0");
  });
});

describe("Ticket-Panel", () => {
  it("berechnet die Auslastungsampel", () => {
    expect(loadIndicator(0, 10)).toMatchObject({ pct: 0, icon: "🟢" });
    expect(loadIndicator(5, 10)).toMatchObject({ pct: 50, icon: "🟡" });
    expect(loadIndicator(8, 10)).toMatchObject({ pct: 80, icon: "🟠" });
    expect(loadIndicator(12, 10)).toMatchObject({ icon: "🔴", label: "Voll", bar: "▰".repeat(10) });
  });

  it("bleibt unter Discords Grenzen für Komponenten und Text", () => {
    const settings = { panelTitle: "Support", panelDescription: "x".repeat(600), panelColor: "#3b82f6", panelRules: "a\nb", panelSignature: "sig", panelShowLoad: true, panelLoadText: "Last", panelShowLogo: true } as never;
    const cats = Array.from({ length: 25 }, (_, i) => ({ id: `c${i}`, label: `Kategorie ${i}`, emoji: "🎫", description: "d", panelText: "t".repeat(400), maxOpen: 10, blockWhenFull: false, open: i % 12 }));
    const p = buildTicketPanel(settings, cats, { serverName: "MM", interactive: true, hasBanner: true, updatedAt: new Date() });
    const count = (cs: { components?: unknown[]; accessory?: unknown }[]): number =>
      cs.reduce((n, c) => n + 1 + (c.components ? count(c.components as never) : 0) + (c.accessory ? 1 : 0), 0);
    expect(count(p.components as never)).toBeLessThanOrEqual(40);
    const texts: string[] = [];
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") {
        for (const [k, x] of Object.entries(v)) {
          if (k === "content" && typeof x === "string") texts.push(x);
          else walk(x);
        }
      }
    };
    walk(p.components);
    expect(texts.join("").length).toBeLessThanOrEqual(4000);
  });
});

describe("Embeds", () => {
  it("füllt Standardwerte und erkennt leere Embeds", () => {
    const d = embedDataSchema.parse({});
    expect(d.color).toBe("#3b82f6");
    expect(hasEmbedContent(d)).toBe(false);
    expect(hasEmbedContent(embedDataSchema.parse({ title: "Regeln" }))).toBe(true);
  });
  it("lehnt unsichere Links ab", () => {
    expect(embedDataSchema.safeParse({ url: "javascript:alert(1)" }).success).toBe(false);
    expect(embedDataSchema.safeParse({ url: "https://maavim-modding.com" }).success).toBe(true);
  });
});

describe("Captcha", () => {
  it("erzeugt Codes nur aus eindeutigen Zeichen", () => {
    for (let i = 0; i < 50; i++) {
      const c = randomCode(6);
      expect(c).toHaveLength(6);
      for (const ch of c) expect(CAPTCHA_ALPHABET).toContain(ch);
    }
    expect(CAPTCHA_ALPHABET).not.toMatch(/[0O1IZ]/);
  });
  it("rendert ein PNG, ohne den Code als Text ins SVG zu schreiben", async () => {
    const svg = captchaSvg("ABC234");
    expect(svg).not.toContain("ABC234");
    expect(svg).not.toContain("<text");
    const png = await captchaPng("ABC234");
    expect(png.subarray(1, 4).toString()).toBe("PNG");
  });
});

describe("Moderation & Befehle", () => {
  it("formatiert Dauern", () => {
    expect(fmtDuration(10 * 60_000)).toBe("10 Min.");
    expect(fmtDuration(3 * 3_600_000)).toBe("3 Std.");
    expect(fmtDuration(2 * 86_400_000)).toBe("2 Tag(e)");
  });
  it("reserviert alle eingebauten Befehlsnamen", () => {
    for (const n of ["ticket", "warn", "ban", "umfrage", "setup"]) expect(RESERVED_COMMANDS).toContain(n);
  });
});
