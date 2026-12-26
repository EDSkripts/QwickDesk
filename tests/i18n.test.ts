import { afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import en from "@/lib/i18n/en.json";
import { t, tb, tr, translate, type Locale } from "@/lib/i18n";
import { setProcessLocale } from "@/lib/i18n/register";
import { trs } from "@/lib/i18n/stored";
import { MODULE_KEYS, parseModuleConfig } from "@/lib/bot/modules";
import { DOC_CATEGORIES, PANEL_TEXTS, POSITIONS, QUESTIONS, TICKET_CATEGORIES } from "@/lib/default-content";
import { swapped } from "@/lib/server/bot-locale";
import { fmtDate, fmtDateTime, LABELS } from "@/lib/format";
import { parseQuickEvent } from "@/lib/quick-event";
import { searchEmojis } from "@/lib/emojis";
import { RESERVED_COMMANDS } from "@/lib/bot/reserved-commands";
import { COMMANDS } from "../bot/commands";
import { AI_COMMAND } from "../bot/modules/ai";
import { SUGGEST_COMMAND } from "../bot/modules/suggestions";

const g = globalThis as unknown as { __qdLocale: () => Locale; __qdProcessLocale?: Locale };
const use = (l: Locale) => { g.__qdLocale = () => l; };
afterEach(() => { use("de"); g.__qdProcessLocale = undefined; });
const dict = en as Record<string, string>;

describe("Wörterbuch", () => {
  it("jeder Text im Code ist übersetzt und en.client.json ist aktuell", () => {
    const r = spawnSync(process.execPath, ["scripts/i18n.mjs", "--check"], { encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });
  it("Platzhalter stimmen in beiden Sprachen überein", () => {
    const ph = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
    expect(Object.entries(dict).filter(([d, e]) => ph(d) !== ph(e)).map(([d]) => d)).toEqual([]);
  });
  it("Grunddaten neuer Server sind übersetzt", () => {
    const all = [...DOC_CATEGORIES, ...Object.values(PANEL_TEXTS), ...TICKET_CATEGORIES.flatMap((c) => [c.label, c.description, c.panelText]), ...POSITIONS.map((p) => p.description), ...QUESTIONS.flatMap((q) => [q.label, q.placeholder])];
    expect(all.filter((s) => s && dict[s] === undefined)).toEqual([]);
  });
});

describe("Sprachwahl", () => {
  it("Englisch und Deutsch, Werte werden eingesetzt", () => {
    use("en");
    expect(t("Speichern")).toBe("Save");
    expect(translate("en", "{0} von", ["Mo"])).toBe("Mo from");
    expect(LABELS.ticketStatus.CLOSED).toBe("Closed");
    expect(tr("Ungültige Discord-ID")).not.toContain("Ungültig");
    use("de");
    expect(t("Speichern")).toBe("Speichern");
    expect(LABELS.ticketStatus.CLOSED).toBe("Geschlossen");
  });
  it("Datum passend zur Sprache", () => {
    const d = new Date(2026, 11, 5, 15, 30);
    expect(fmtDateTime(d)).toBe("05.12.2026, 15:30 Uhr");
    use("en");
    expect(fmtDate(d)).toBe("05 Dec 2026");
    expect(fmtDateTime(d)).toBe("05 Dec 2026, 15:30");
  });
  it("Bot-Sprache ist unabhängig von der Sprache des Dashboards", () => {
    use("en"); setProcessLocale("de");
    expect(tb("Willkommen!")).toBe("Willkommen!");
    expect((parseModuleConfig("welcome", {}) as { welcome: { title: string } }).welcome.title).toBe("Willkommen!");
    setProcessLocale("en");
    expect((parseModuleConfig("welcome", {}) as { welcome: { title: string } }).welcome.title).toBe("Welcome!");
  });
  it("Vorgaben aller Module sind auf Englisch ohne deutsche Reste", () => {
    use("en"); setProcessLocale("en");
    for (const k of MODULE_KEYS) expect(JSON.stringify(parseModuleConfig(k, {})), k).not.toMatch(/[äöüßÄÖÜ„]/);
  });
});

describe("Gespeicherte Texte", () => {
  it("werden in der Sprache des Betrachters gezeigt", () => {
    use("en");
    expect(trs("Ticketkategorie „VIP“ gespeichert")).toBe(dict["Ticketkategorie „{0}“ gespeichert"]!.replace("{0}", "VIP"));
    expect(trs("Discord-Einstellungen geändert")).toBe(dict["Discord-Einstellungen geändert"]);
    expect(trs("Eigener Text vom Team")).toBe("Eigener Text vom Team");
    const e = trs("Ticketkategorie „VIP“ gespeichert");
    use("de");
    expect(trs(e)).toBe("Ticketkategorie „VIP“ gespeichert");
    expect(trs("Discord-Einstellungen geändert")).toBe("Discord-Einstellungen geändert");
  });
  it("beim Umstellen wechseln nur unveränderte Standardtexte", () => {
    expect(swapped("Allgemeiner Support", "Allgemeiner Support", "en")).toBe("General support");
    expect(swapped("General support", "Allgemeiner Support", "de")).toBe("Allgemeiner Support");
    expect(swapped("Mein Support", "Allgemeiner Support", "en")).toBeUndefined();
  });
});

describe("Slash-Befehle", () => {
  const all = [...COMMANDS, AI_COMMAND, SUGGEST_COMMAND] as unknown as { name: string; name_localizations?: { de?: string }; description: string; options?: unknown[] }[];
  it("englische Namen, deutsche Übersetzung, gültig und eindeutig", () => {
    const names = all.map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(["apply", "application-status", "events", "poll", "ask", "suggest"]));
    expect(new Set(names).size).toBe(names.length);
    const de = all.map((c) => c.name_localizations?.de ?? c.name);
    expect(new Set(de).size).toBe(de.length);
    for (const n of [...names, ...de]) expect(RESERVED_COMMANDS as readonly string[], n).toContain(n);
    const walk = (n: { name: string; description?: string; options?: unknown[]; choices?: { name: string }[] }) => {
      expect(n.name).toMatch(/^[a-z0-9_-]{1,32}$/);
      if (n.description !== undefined) { expect(n.description.length).toBeGreaterThan(0); expect(n.description.length).toBeLessThanOrEqual(100); expect(n.description).not.toMatch(/[äöüß]/); }
      for (const c of n.choices ?? []) expect(c.name).not.toMatch(/[äöüß]/);
      const sub = (n.options ?? []) as typeof n[];
      expect(new Set(sub.map((o) => o.name)).size).toBe(sub.length);
      sub.forEach(walk);
    };
    all.forEach(walk);
  });
});

describe("Englische Eingaben", () => {
  const now = new Date(2026, 11, 14, 10, 0); // Montag
  const at = (s: string) => { const q = parseQuickEvent(s, now)!; return [q.title, q.start.getDate(), q.start.getMonth() + 1, q.start.getHours(), q.start.getMinutes(), (q.end.getTime() - q.start.getTime()) / 60_000, q.allDay]; };
  it("Schnelleingabe versteht am/pm, Wochentage und Monatsnamen", () => {
    use("en");
    expect(at("Meeting tomorrow 3pm")).toEqual(["Meeting", 15, 12, 15, 0, 60, false]);
    expect(at("Support call Fri 2-3:30pm")).toEqual(["Support call", 18, 12, 14, 0, 90, false]);
    expect(at("Lunch today 11am-1pm")).toEqual(["Lunch", 14, 12, 11, 0, 120, false]);
    expect(at("Call 3 - 4 pm tomorrow")).toEqual(["Call", 15, 12, 15, 0, 60, false]);
    expect(at("Dentist on 18 Dec at 9:30 am 30 minutes")).toEqual(["Dentist", 18, 12, 9, 30, 30, false]);
    expect(at("Marketing 5 review on Wednesday 15:00")).toEqual(["Marketing 5 review", 16, 12, 15, 0, 60, false]);
    expect(at("Release Dec 20")).toEqual(["Release", 20, 12, 0, 0, 1440, true]);
  });
  it("Emoji-Suche findet deutsche und englische Begriffe", () => {
    expect(searchEmojis("fire").map((x) => x.e)).toContain("🔥");
    expect(searchEmojis("feuer").map((x) => x.e)).toContain("🔥");
  });
});
