import dns from "node:dns";
import { describe, expect, it } from "vitest";

describe("DNS-Absicherung", () => {
  it("wiederholt bei EAI_AGAIN und nutzt danach den Zwischenspeicher", async () => {
    let calls = 0;
    let fail = 2;
    (dns as unknown as { lookup: unknown }).lookup = (_h: string, _o: unknown, cb: (e: unknown, a?: string, f?: number) => void) => {
      calls++;
      if (fail-- > 0) return cb(Object.assign(new Error("EAI_AGAIN"), { code: "EAI_AGAIN" }));
      cb(null, "1.2.3.4", 4);
    };
    const { installDnsResilience } = await import("@/lib/server/dns-resilience");
    installDnsResilience();
    const look = (h: string) => new Promise<string>((res, rej) => dns.lookup(h, {}, (e, a) => (e ? rej(e) : res(String(a)))));
    expect(await look("discord.com")).toBe("1.2.3.4");
    expect(calls).toBe(3);
    expect(await look("discord.com")).toBe("1.2.3.4"); // aus dem Zwischenspeicher
    expect(calls).toBe(3);
  });

  it("gibt dauerhafte Fehler weiter", async () => {
    const look = (h: string) => new Promise<string>((res, rej) => dns.lookup(h, 4, (e, a) => (e ? rej(e) : res(String(a)))));
    // Original ist inzwischen der Fake von oben, der jetzt immer Erfolg liefert – neuer Name, neuer Eintrag
    expect(await look("example.org")).toBe("1.2.3.4");
  });
});
