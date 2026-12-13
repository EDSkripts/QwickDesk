import { describe, expect, it } from "vitest";
import { answersFromForm, isHoneypotFilled, publicApplicationSchema } from "@/lib/public-application";

const base = { positionId: "pos1", discordId: "123456789012345678", consent: true, website: "" };

describe("publicApplicationSchema", () => {
  it("akzeptiert eine Discord-ID, auch als Erwähnung kopiert", () => {
    expect(publicApplicationSchema.parse(base).discordId).toBe("123456789012345678");
    expect(publicApplicationSchema.parse({ ...base, discordId: " <@!123456789012345678> " }).discordId).toBe("123456789012345678");
  });

  it("verlangt Einwilligung und eine echte Discord-ID statt eines Namens", () => {
    expect(publicApplicationSchema.safeParse({ ...base, consent: false }).success).toBe(false);
    for (const id of ["maxmuster", "12345", "123456789012345678901", "12345678901234567a", "https://evil.example"]) expect(publicApplicationSchema.safeParse({ ...base, discordId: id }).success, id).toBe(false);
  });
});

describe("answersFromForm", () => {
  it("liest nur Fragefelder und kürzt lange Antworten", () => {
    const a = answersFromForm([["q_abc", "Hallo"], ["name", "x"], ["q_long", "y".repeat(5000)]]);
    expect(a).toEqual({ abc: "Hallo", long: "y".repeat(4000) });
  });
});

describe("isHoneypotFilled", () => {
  it("erkennt ausgefüllte Falle", () => {
    expect(isHoneypotFilled("http://spam")).toBe(true);
    expect(isHoneypotFilled("")).toBe(false);
    expect(isHoneypotFilled(null)).toBe(false);
  });
});

describe("Bewerbungsstand-Abfrage", () => {
  it("liest die Bewerbungsnummer in allen üblichen Schreibweisen", async () => {
    const { parseApplicationNo } = await import("@/lib/public-application");
    for (const s of ["B-0007", "b0007", "B 7", "#7", "7", " 0007 "]) expect(parseApplicationNo(s), s).toBe(7);
    for (const s of ["", "B-", "0", "abc", "B-12a", "1; DROP"]) expect(parseApplicationNo(s), s).toBeNull();
  });
  it("braucht Nummer und gültigen Discord-Namen", async () => {
    const { statusLookupSchema } = await import("@/lib/public-application");
    expect(statusLookupSchema.parse({ number: "B-0012", discord: "@MaxMuster" })).toEqual({ number: 12, discord: "MaxMuster" });
    expect(statusLookupSchema.parse({ number: "12", discord: "123456789012345678" }).discord).toBe("123456789012345678");
    expect(statusLookupSchema.safeParse({ number: "xyz", discord: "maxmuster" }).success).toBe(false);
    expect(statusLookupSchema.safeParse({ number: "B-0001", discord: "a" }).success).toBe(false);
  });
  it("zeigt für jeden Status einen Text, aber keine internen Details", async () => {
    const { PUBLIC_STATUS } = await import("@/lib/public-application");
    expect(Object.keys(PUBLIC_STATUS).sort()).toEqual(["ACCEPTED", "INTERVIEW", "IN_REVIEW", "NEW", "ON_HOLD", "REJECTED"]);
  });
});

describe("Bewerbungskriterien", () => {
  it("zeigt alle Zeilen und teilt in Abschnitte", async () => {
    const { requirementLines, requirementSections } = await import("@/lib/public-application");
    const text = ["# Das solltest du mitbringen", ...Array.from({ length: 12 }, (_, i) => `* Punkt ${i + 1}`), "", "# Wünschenswert, aber kein Muss", "* Lua", "- SQL", "# Das gehört in deine Bewerbung", "Ein kurzer Text über dich"].join("\n");
    const lines = requirementLines(text);
    expect(lines).toHaveLength(18);
    const secs = requirementSections(lines);
    expect(secs.map((s) => s.title)).toEqual(["Das solltest du mitbringen", "Wünschenswert, aber kein Muss", "Das gehört in deine Bewerbung"]);
    expect(secs[0].items).toHaveLength(12);
    expect(secs[1].items).toEqual(["Lua", "SQL"]);
    expect(requirementSections(["Ohne Überschrift"])).toEqual([{ title: null, items: ["Ohne Überschrift"] }]);
  });
});
