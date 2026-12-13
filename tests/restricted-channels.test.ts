import { describe, expect, it } from "vitest";
import { allowedLabel, classifyMessage, isAllowed, parsePrefixes } from "@/lib/bot/restricted";

const P = parsePrefixes("! ?");
const msg = (content: string, attachments: { contentType?: string; name?: string }[] = [], embeds: { type?: string }[] = []) => classifyMessage({ content, attachments, embeds }, P);

describe("Eingeschränkte Kanäle", () => {
  it("erkennt Bilder, Videos und Befehle", () => {
    expect(msg("", [{ contentType: "image/png", name: "a.png" }])).toEqual({ image: true, video: false, command: false });
    expect(msg("schau mal", [{ contentType: "video/mp4", name: "clip.mp4" }]).video).toBe(true);
    expect(msg("https://cdn.example.com/x.gif?size=2").image).toBe(true);
    expect(msg("", [], [{ type: "gifv" }]).image).toBe(true);
    expect(msg("!rank").command).toBe(true);
    expect(msg("?help").command).toBe(true);
    expect(msg("hallo").command).toBe(false);
    expect(msg("", [{ name: "foto.JPG" }]).image).toBe(true);
  });

  it("entscheidet nach Regel", () => {
    const imagesOnly = { images: true, videos: false, commands: false };
    expect(isAllowed(imagesOnly, msg("Mein Setup", [{ contentType: "image/jpeg" }]))).toBe(true);
    expect(isAllowed(imagesOnly, msg("nur Text"))).toBe(false);
    expect(isAllowed(imagesOnly, msg("", [{ contentType: "video/mp4" }]))).toBe(false);
    expect(isAllowed({ images: false, videos: false, commands: true }, msg("!level"))).toBe(true);
  });

  it("baut den Hinweistext", () => {
    expect(allowedLabel({ images: true, videos: false, commands: false })).toBe("Bilder");
    expect(allowedLabel({ images: true, videos: true, commands: true })).toBe("Bilder, Videos und Befehle");
    expect(allowedLabel({ images: false, videos: false, commands: false })).toBe("keine Nachrichten");
  });
});
