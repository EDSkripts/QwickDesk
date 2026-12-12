import { describe, expect, it } from "vitest";
import { answersFromForm, isHoneypotFilled, publicApplicationSchema } from "@/lib/public-application";

const base = { positionId: "pos1", discord: "maxmuster", consent: true, website: "" };

describe("publicApplicationSchema", () => {
  it("akzeptiert gültige Angaben und entfernt ein führendes @", () => {
    expect(publicApplicationSchema.parse(base).discord).toBe("maxmuster");
    expect(publicApplicationSchema.parse({ ...base, discord: "@max.muster_1" }).discord).toBe("max.muster_1");
    expect(publicApplicationSchema.safeParse({ ...base, discord: "Max#1234" }).success).toBe(true);
  });

  it("verlangt Einwilligung und gültigen Discord-Namen", () => {
    expect(publicApplicationSchema.safeParse({ ...base, consent: false }).success).toBe(false);
    expect(publicApplicationSchema.safeParse({ ...base, discord: "a" }).success).toBe(false);
    expect(publicApplicationSchema.safeParse({ ...base, discord: "max muster" }).success).toBe(false);
    expect(publicApplicationSchema.safeParse({ ...base, discord: "https://evil.example" }).success).toBe(false);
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
    expect(statusLookupSchema.safeParse({ number: "xyz", discord: "maxmuster" }).success).toBe(false);
    expect(statusLookupSchema.safeParse({ number: "B-0001", discord: "a" }).success).toBe(false);
  });
  it("zeigt für jeden Status einen Text, aber keine internen Details", async () => {
    const { PUBLIC_STATUS } = await import("@/lib/public-application");
    expect(Object.keys(PUBLIC_STATUS).sort()).toEqual(["ACCEPTED", "INTERVIEW", "IN_REVIEW", "NEW", "ON_HOLD", "REJECTED"]);
  });
});
