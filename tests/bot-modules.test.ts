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
    const settings = { panelTitle: "Support", panelDescription: "x".repeat(600), panelColor: "#e6e6e6", panelRules: "a\nb", panelSignature: "sig", panelShowLoad: true, panelLoadText: "Last", panelShowLogo: true } as never;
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

describe("Bewerbungs-Panel", () => {
  it("hat sinnvolle Standardwerte und gehört nicht in die Bot-Modulliste", async () => {
    const { parseModuleConfig, BOT_MODULE_KEYS } = await import("@/lib/bot/modules");
    const c = parseModuleConfig("applications", undefined);
    expect(c.channelId).toBeNull();
    expect(c.color).toBe("#3f90ff");
    expect(c.panelButton).toBe("Jetzt bewerben");
    expect(c.showPositions).toBe(true);
    expect(BOT_MODULE_KEYS).not.toContain("applications");
  });
  it("lehnt ungültige Kanal-IDs und Farben ab", async () => {
    const { applicationsSchema } = await import("@/lib/bot/modules");
    expect(applicationsSchema.safeParse({ channelId: "abc" }).success).toBe(false);
    expect(applicationsSchema.safeParse({ color: "blau" }).success).toBe(false);
  });
});

describe("Embeds", () => {
  it("füllt Standardwerte und erkennt leere Embeds", () => {
    const d = embedDataSchema.parse({});
    expect(d.color).toBe("#3f90ff");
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

import { decodeXml, newSince, parseFeed } from "@/lib/bot/feeds";

describe("Social-Feeds", () => {
  const atom = `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"><title>Maavim Modding</title>
    <entry><id>yt:video:B</id><yt:videoId>B</yt:videoId><title>Neues Update &amp; Fixes</title><link rel="alternate" href="https://www.youtube.com/watch?v=B"/><author><name>Maavim</name></author></entry>
    <entry><id>yt:video:A</id><yt:videoId>A</yt:videoId><title>Erstes Video</title><link rel="alternate" href="https://www.youtube.com/watch?v=A"/><author><name>Maavim</name></author></entry></feed>`;
  const rss = `<rss><channel><title>Blog</title><item><title><![CDATA[Beitrag 2]]></title><link>https://x.de/2</link><guid>2</guid></item><item><title>Beitrag 1</title><link>https://x.de/1</link><guid>1</guid></item></channel></rss>`;

  it("liest YouTube/Atom und RSS", () => {
    expect(parseFeed(atom)[0]).toEqual({ id: "B", title: "Neues Update & Fixes", url: "https://www.youtube.com/watch?v=B", author: "Maavim" });
    expect(parseFeed(rss).map((i) => i.id)).toEqual(["2", "1"]);
    expect(parseFeed(rss)[0]).toMatchObject({ title: "Beitrag 2", author: "Blog" });
    expect(decodeXml("&#228;&#x1F680; &lt;b&gt;")).toBe("ä🚀 <b>");
  });

  it("postet beim ersten Abruf nichts und danach nur Neues (älteste zuerst)", () => {
    const items = parseFeed(rss);
    expect(newSince(items, null)).toEqual([]);
    expect(newSince(items, "2")).toEqual([]);
    expect(newSince(items, "1").map((i) => i.id)).toEqual(["2"]);
    expect(newSince(items, "verschwunden").map((i) => i.id)).toEqual(["2"]); // nur der neueste, kein Spam
  });
});
