import { describe, expect, it } from "vitest";
import { createRenameLimiter, ticketChannelBase, ticketChannelName } from "@/lib/bot/ticket-channel-name";

describe("ticketChannelName", () => {
  it("setzt den farbigen Status vor den Namen", () => {
    expect(ticketChannelName("ticket-0001-enno", "OPEN")).toBe("🟢┃ticket-0001-enno");
    expect(ticketChannelName("ticket-0001-enno", "IN_PROGRESS")).toBe("🟡┃ticket-0001-enno");
    expect(ticketChannelName("ticket-0001-enno", "WAITING")).toBe("🔵┃ticket-0001-enno");
    expect(ticketChannelName("ticket-0001-enno", "CLOSED")).toBe("🔴┃closed-0001-enno");
  });

  it("ersetzt einen vorhandenen Status statt ihn zu stapeln", () => {
    const a = ticketChannelName("ticket-0001-enno", "OPEN");
    const b = ticketChannelName(a, "WAITING");
    const c = ticketChannelName(b, "CLOSED");
    const d = ticketChannelName(c, "IN_PROGRESS");
    expect([b, c, d]).toEqual(["🔵┃ticket-0001-enno", "🔴┃closed-0001-enno", "🟡┃ticket-0001-enno"]);
  });

  it("übernimmt alte Namen ohne Status (closed-/ticket-)", () => {
    expect(ticketChannelName("closed-0002-max", "WAITING")).toBe("🔵┃ticket-0002-max");
    expect(ticketChannelBase("🟡┃ticket-0003-a")).toBe("0003-a");
  });

  it("bleibt unter 100 Zeichen", () => {
    expect(ticketChannelName(`ticket-${"x".repeat(200)}`, "OPEN").length).toBeLessThanOrEqual(100);
  });
});

describe("createRenameLimiter", () => {
  it("erlaubt höchstens 2 Umbenennungen pro 10 Minuten und Kanal", () => {
    const l = createRenameLimiter();
    expect(l.tryTake("a", 0)).toBe(true);
    expect(l.tryTake("a", 1000)).toBe(true);
    expect(l.tryTake("a", 2000)).toBe(false);
    expect(l.tryTake("b", 2000)).toBe(true);
    expect(l.tryTake("a", 10 * 60_000 + 1)).toBe(true);
  });
});
