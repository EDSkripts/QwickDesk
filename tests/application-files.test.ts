import { mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { APPLY_FILES, checkApplyFiles } from "@/lib/public-application";

let dir = "";
let storage: typeof import("@/lib/server/storage");

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "nx-upl-"));
  vi.stubEnv("UPLOAD_DIR", dir);
  vi.resetModules();
  storage = await import("@/lib/server/storage");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

const mp4 = () => new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]);
const pdf = () => new TextEncoder().encode("%PDF-1.7\n1 0 obj\n");

describe("Anhänge in Bewerbungen", () => {
  it("speichert MP4 und PDF und erkennt den Typ auch ohne Browserangabe", async () => {
    const v = await storage.storeFile(new File([mp4()], "clip.mp4", { type: "" }), { applicationOnly: true });
    expect(v.mimeType).toBe("video/mp4");
    expect(v.storagePath).toMatch(/\.mp4$/);
    expect((await stat(storage.storedFilePath(v.storagePath))).size).toBe(16);
    const p = await storage.storeFile(new File([pdf()], "lebenslauf.pdf", { type: "application/pdf" }), { applicationOnly: true });
    expect(p.mimeType).toBe("application/pdf");
  });

  it("lehnt getarnte und nicht erlaubte Dateien ab", async () => {
    await expect(storage.storeFile(new File([pdf()], "video.mp4", { type: "video/mp4" }), { applicationOnly: true })).rejects.toThrow(/Dateiinhalt/);
    await expect(storage.storeFile(new File(["MZ"], "tool.exe", { type: "application/x-msdownload" }), { applicationOnly: true })).rejects.toThrow(/nicht erlaubt/);
    await expect(storage.storeFile(new File(["<svg/>"], "bild.svg", { type: "image/svg+xml" }), { applicationOnly: true })).rejects.toThrow(/nicht erlaubt/);
  });

  it("begrenzt Anzahl und Gesamtgröße", () => {
    const mb = 1024 * 1024;
    expect(checkApplyFiles([])).toBeNull();
    expect(checkApplyFiles([{ name: "a", size: 10 * mb }, { name: "b", size: 30 * mb }])).toBeNull();
    expect(checkApplyFiles(Array.from({ length: APPLY_FILES.maxCount + 1 }, (_, i) => ({ name: `f${i}`, size: 1 })))).toMatch(/höchstens/);
    expect(checkApplyFiles([{ name: "a", size: 30 * mb }, { name: "b", size: 30 * mb }])).toMatch(/zu groß/);
    expect(checkApplyFiles([{ name: "leer.pdf", size: 0 }])).toMatch(/leer/);
  });
});
