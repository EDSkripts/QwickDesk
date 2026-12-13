import { describe, expect, it } from "vitest";
import { TEBEX_ID_RE, fillTemplate, insertTemplate } from "@/lib/ticket-templates";

describe("Ticket-Vorlagen", () => {
  it("ersetzt bekannte Platzhalter, unabhängig von Groß-/Kleinschreibung", () => {
    expect(fillTemplate("Hallo {user}, Ticket {Ticket} ({kategorie}) – {bearbeiter}", { user: "Sgt", ticket: "#0012", kategorie: "Support", bearbeiter: "Maavim" }))
      .toBe("Hallo Sgt, Ticket #0012 (Support) – Maavim");
  });
  it("lässt unbekannte Platzhalter stehen und leert fehlende Werte", () => {
    expect(fillTemplate("{foo} {tebex}", { tebex: null })).toBe("{foo} ");
  });
  it("fügt an vorhandenen Text mit Leerzeile an", () => {
    expect(insertTemplate("", "A")).toBe("A");
    expect(insertTemplate("Text  \n", "A")).toBe("Text\n\nA");
  });
  it("prüft Tebex-IDs", () => {
    expect(TEBEX_ID_RE.test("tbx-12a34b56c78-d9e0f1")).toBe(true);
    expect(TEBEX_ID_RE.test("a b")).toBe(false);
    expect(TEBEX_ID_RE.test("<script>")).toBe(false);
  });
});
