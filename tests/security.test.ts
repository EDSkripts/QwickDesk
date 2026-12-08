import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, maskSecret, safeEqual, sha256 } from "@/lib/server/crypto";
import { scrubSensitive } from "@/lib/server/events";
import { passwordPolicyError } from "@/lib/server/password";
import { can, canAny, OWNER_POSITION, PERMISSIONS } from "@/lib/permissions";

describe("Verschlüsselung von Secrets", () => {
  it("verschlüsselt und entschlüsselt verlustfrei, mit zufälligem IV", () => {
    const secret = "MTIzNDU2Nzg5MDEyMzQ1Njc4.GhIjKl.abcdefghijklmnopqrstuvwxyz0123";
    const a = encryptSecret(secret);
    const b = encryptSecret(secret);
    expect(a).not.toBe(b);
    expect(a).not.toContain(secret);
    expect(decryptSecret(a)).toBe(secret);
  });
  it("erkennt manipulierte Daten (GCM-Auth-Tag)", () => {
    const enc = encryptSecret("geheim");
    const parts = enc.split(".");
    parts[3] = Buffer.from("manipuliert").toString("base64");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });
  it("zeigt Secrets nur maskiert", () => {
    expect(maskSecret("abcdefghijklmnop")).toBe("••••••••mnop");
    expect(maskSecret(null)).toBeNull();
  });
  it("vergleicht zeitkonstant", () => {
    expect(safeEqual(sha256("a"), sha256("a"))).toBe(true);
    expect(safeEqual(sha256("a"), sha256("b"))).toBe(false);
    expect(safeEqual("kurz", "länger")).toBe(false);
  });
});

describe("scrubSensitive – nichts Sensibles in Reports", () => {
  it("entfernt Webhook-URLs, Bot-Tokens, Hashes und Passwörter", () => {
    const text = [
      "Webhook https://discord.com/api/webhooks/123456789012345678/abcDEF_ghi-JKL",
      "Token MTIzNDU2Nzg5MDEyMzQ1Njc4OTA.GhIjKl.abcdefghijklmnopqrstuvwxyz01234",
      "Hash $argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA",
      "password=Hunter2Hunter2",
    ].join(" | ");
    const out = scrubSensitive(text);
    expect(out).not.toMatch(/webhooks\/\d+/);
    expect(out).not.toContain("GhIjKl");
    expect(out).not.toContain("$argon2");
    expect(out).not.toContain("Hunter2");
  });
});

describe("Passwortrichtlinie", () => {
  it("verlangt Länge, Buchstaben und Zahlen", () => {
    expect(passwordPolicyError("kurz1")).not.toBeNull();
    expect(passwordPolicyError("nurbuchstabenhier")).not.toBeNull();
    expect(passwordPolicyError("1234567890123")).not.toBeNull();
    expect(passwordPolicyError("SicheresPasswort2026")).toBeNull();
  });
});

describe("Berechtigungen", () => {
  const ctx = (perms: string[], rolePosition = 10) => ({ permissions: new Set(perms), rolePosition });
  it("prüft einzelne Rechte", () => {
    expect(can(ctx(["tickets.view"]) as never, "tickets.view")).toBe(true);
    expect(can(ctx(["tickets.view"]) as never, "tickets.delete")).toBe(false);
    expect(can(null, "tickets.view")).toBe(false);
  });
  it("Owner hat alle Rechte", () => {
    const owner = ctx([], OWNER_POSITION) as never;
    for (const key of Object.keys(PERMISSIONS)) expect(can(owner, key as never)).toBe(true);
  });
  it("canAny", () => {
    expect(canAny(ctx(["tasks.create"]) as never, ["tasks.manage", "tasks.create"])).toBe(true);
    expect(canAny(ctx([]) as never, ["tasks.manage"])).toBe(false);
  });
});
