import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { aiSchema, honeypotSchema, LOG_EVENT_KEYS, MOD_LOG_EVENTS, serverLogSchema, welcomeSchema } from "@/lib/bot/modules";
import { CARD_H, CARD_W, escapeXml, fitFontSize, renderWelcomeCard } from "@/lib/bot/welcome-card";
import { splitMessage } from "@/lib/bot/split-message";
import { buildSystemPrompt } from "@/lib/ai/prompt";
import { decodeEntities, htmlToText, isPrivateIp } from "@/lib/ai/fetch-page";

describe("Server-Log", () => {
  it("Standard: Moderation, Löschen, Rollen, Kanäle an – Bearbeiten, Beitritt, Sprachkanal aus", () => {
    const c = serverLogSchema.parse({});
    expect(c.events.modBan && c.events.memberTimeout && c.events.messageDelete && c.events.roleCreate && c.events.channelDelete).toBe(true);
    expect(c.events.messageUpdate || c.events.memberJoin || c.events.voiceJoin || c.events.nicknameChange).toBe(false);
    expect(Object.keys(c.events).sort()).toEqual([...LOG_EVENT_KEYS].sort());
  });
  it("Moderations-Ereignisse gehen in den Moderator-Kanal", () => {
    expect(MOD_LOG_EVENTS.has("modBan")).toBe(true);
    expect(MOD_LOG_EVENTS.has("honeypot")).toBe(true);
    expect(MOD_LOG_EVENTS.has("messageDelete")).toBe(false);
  });
});

describe("Honeypot", () => {
  it("Standard ist Softban mit Löschen der Nachrichten von 1 Tag", () => {
    const c = honeypotSchema.parse({});
    expect(c.action).toBe("SOFTBAN");
    expect(c.deleteDays).toBe(1);
    expect(honeypotSchema.safeParse({ deleteDays: 8 }).success).toBe(false);
  });
});

describe("Willkommenskarte", () => {
  it("escaped Sonderzeichen für SVG", () => {
    expect(escapeXml(`<a & "b">'`)).toBe("&lt;a &amp; &quot;b&quot;&gt;&apos;");
  });
  it("verkleinert lange Titel, bleibt aber lesbar", () => {
    expect(fitFontSize("kurz", 880, 40, 18)).toBe(40);
    expect(fitFontSize("x".repeat(120), 880, 40, 18)).toBe(18);
  });
  it("rendert ein PNG in 1024 × 450", async () => {
    const png = await renderWelcomeCard({ config: welcomeSchema.parse({}).card, title: "Test <ist> & beigetreten", subtitle: "Mitglied #1", fallbackName: "Test" });
    const meta = await sharp(png).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["png", CARD_W, CARD_H]);
  });
});

describe("KI-Assistent", () => {
  const cfg = aiSchema.parse({});
  it("Standard: Opus 5.5, kurze Denktiefe, Websuche aus, Limits gesetzt", () => {
    expect(cfg.model).toBe("claude-opus-5-5");
    expect(cfg.webSearch).toBe(false);
    expect(cfg.dailyLimit).toBeGreaterThan(0);
  });
  it("System-Prompt enthält Wissen und Regeln, aber nichts Veränderliches (Cache)", () => {
    const p = buildSystemPrompt(cfg, [{ id: "1", title: "FAQ \"Install\"", content: "Mods kommen in den Ordner /mods.", sourceUrl: "https://example.com/a?b=1&c=2" }]);
    expect(p).toContain("Mods kommen in den Ordner /mods.");
    expect(p).toContain('titel="FAQ &quot;Install&quot;"');
    expect(p).toContain("quelle=\"https://example.com/a?b=1&amp;c=2\"");
    expect(p).toContain("@everyone");
    expect(p).not.toMatch(/\d{1,2}\.\d{1,2}\.\d{4}/); // kein Datum
    expect(buildSystemPrompt(cfg, [])).toBe(buildSystemPrompt(cfg, []));
  });
  it("teilt lange Antworten für Discord auf", () => {
    const parts = splitMessage(`${"a".repeat(1500)}\n${"b".repeat(1500)}`);
    expect(parts).toHaveLength(2);
    expect(parts.every((p) => p.length <= 2000)).toBe(true);
    expect(splitMessage("kurz")).toEqual(["kurz"]);
  });
});

describe("Webseiten-Import", () => {
  it("blockiert interne Adressen", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "::1", "fd00::1", "::ffff:127.0.0.1", "0.0.0.0"]) expect(isPrivateIp(ip), ip).toBe(true);
    for (const ip of ["94.249.241.142", "1.1.1.1", "2a00:1450:4001::200e"]) expect(isPrivateIp(ip), ip).toBe(false);
  });
  it("macht aus HTML lesbaren Text ohne Skripte", () => {
    const r = htmlToText(`<html><head><title>FAQ &amp; Hilfe</title><script>alert(1)</script></head><body><nav>Menü</nav><h1>Installation</h1><p>Schritt&nbsp;1: &bdquo;Mods&ldquo; laden</p><ul><li>A</li><li>B</li></ul><style>.x{}</style></body></html>`);
    expect(r.title).toBe("FAQ & Hilfe");
    expect(r.text).toContain("Installation");
    expect(r.text).toContain("Schritt 1: „Mods“ laden");
    expect(r.text).toContain("• A");
    expect(r.text).not.toMatch(/alert|Menü|\.x\{/);
  });
  it("dekodiert Entities", () => {
    expect(decodeEntities("&#228;&#x00FC;&uuml;&unbekannt;")).toBe("äüü&unbekannt;");
  });
});
