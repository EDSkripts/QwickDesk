import { describe, expect, it } from "vitest";
import { approval, splitMessage, SUGGESTION_CLOSED, SUGGESTION_STATUS_KEYS } from "@/lib/suggestions";
import { parseModuleConfig } from "@/lib/bot/modules";
import { RESERVED_COMMANDS } from "@/lib/bot/reserved-commands";

describe("Vorschläge", () => {
  it("nimmt die erste Zeile als Titel, wenn danach Text folgt", () => {
    expect(splitMessage("**Mod-Showcase-Kanal**\nEin eigener Kanal, in dem man fertige Mods zeigen kann.")).toEqual({ title: "Mod-Showcase-Kanal", content: "Ein eigener Kanal, in dem man fertige Mods zeigen kann." });
  });
  it("kürzt einzeilige lange Texte für den Titel und behält den ganzen Text", () => {
    const long = "Wir sollten einen wöchentlichen Mod-Wettbewerb mit kleinen Preisen und einer Abstimmung der Community veranstalten";
    const r = splitMessage(long);
    expect(r.content).toBe(long);
    expect(r.title.length).toBeLessThanOrEqual(80);
    expect(r.title.endsWith("…")).toBe(true);
  });
  it("berechnet die Zustimmung", () => {
    expect(approval(0, 0)).toBeNull();
    expect(approval(3, 1)).toBe(75);
    expect(approval(0, 4)).toBe(0);
  });
  it("hat sinnvolle Standardwerte und schließt nur Endzustände", () => {
    const c = parseModuleConfig("suggestions", {});
    expect(c).toMatchObject({ channelId: null, createThread: true, convertMessages: true, cooldownMin: 10, dmAuthor: true });
    expect(SUGGESTION_CLOSED).toEqual(["ACCEPTED", "REJECTED", "DONE"]);
    expect(SUGGESTION_STATUS_KEYS).toHaveLength(6);
  });
  it("reserviert /vorschlag gegen eigene Befehle", () => {
    expect(RESERVED_COMMANDS).toContain("vorschlag");
  });
});
