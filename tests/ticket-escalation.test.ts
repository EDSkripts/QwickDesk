import { describe, expect, it } from "vitest";
import { parseEscalation } from "@/lib/ticket-escalation";

describe("parseEscalation", () => {
  it("liest gültige Stufen", () => {
    expect(parseEscalation([{ name: "Senior", roleIds: ["123456789012345678"] }])).toEqual([{ name: "Senior", roleIds: ["123456789012345678"] }]);
  });
  it("verwirft ungültige Daten statt zu werfen", () => {
    expect(parseEscalation(null)).toEqual([]);
    expect(parseEscalation([{ name: "", roleIds: [] }])).toEqual([]);
    expect(parseEscalation([{ name: "X", roleIds: ["abc"] }])).toEqual([]);
  });
  it("höchstens 5 Stufen", () => {
    expect(parseEscalation(Array.from({ length: 6 }, (_, i) => ({ name: `S${i}`, roleIds: [] })))).toEqual([]);
  });
});
