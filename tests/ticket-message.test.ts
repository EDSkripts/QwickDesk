import { describe, expect, it } from "vitest";
import { replyDelivery, webMessageParts } from "@/lib/bot/ticket-message";
import { isCopyableAttachment } from "@/lib/server/discord-attachments";

describe("webMessageParts", () => {
  it("baut eine normale Nachricht mit fettem Namen und Rolle", () => {
    expect(webMessageParts("System Owner", true, "test zurück")).toEqual(["**System Owner** · Team\ntest zurück"]);
    expect(webMessageParts("Max", false, "hallo")).toEqual(["**Max** · Nutzer\nhallo"]);
  });

  it("entfernt Markdown-Zeichen aus dem Namen", () => {
    expect(webMessageParts("*Evil*_~`|", true, "x")[0].startsWith("**Evil** · Team")).toBe(true);
  });

  it("schickt bei leerem Text nur die Kopfzeile", () => {
    expect(webMessageParts("A", true, "   ")).toEqual(["**A** · Team"]);
  });

  it("teilt lange Texte unterhalb des Discord-Limits auf", () => {
    const text = Array.from({ length: 300 }, (_, i) => `Zeile ${i} mit etwas Inhalt`).join("\n");
    const parts = webMessageParts("A", true, text, 2000);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(2000);
    expect(parts.join("\n").replace(/^\*\*A\*\* · Team\n/, "")).toBe(text);
  });

  it("schneidet auch Text ohne Leerzeichen hart", () => {
    const parts = webMessageParts("A", true, "x".repeat(5000), 2000);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(2000);
    expect(parts.join("").length).toBe("**A** · Team\n".length + 5000);
  });
});

describe("isCopyableAttachment", () => {
  const ok = { url: "https://cdn.discordapp.com/attachments/1/2/image.png?ex=1", mimeType: "image/png", size: 9000 };
  it("kopiert erlaubte Dateien vom Discord-CDN", () => {
    expect(isCopyableAttachment(ok)).toBe(true);
    expect(isCopyableAttachment({ ...ok, url: "https://media.discordapp.net/attachments/1/2/a.png" })).toBe(true);
  });
  it("lehnt fremde Hosts, unerlaubte Typen und leere/zu große Dateien ab", () => {
    expect(isCopyableAttachment({ ...ok, url: "https://evil.example/cdn.discordapp.com/x.png" })).toBe(false);
    expect(isCopyableAttachment({ ...ok, url: "http://cdn.discordapp.com/x.png" })).toBe(false);
    expect(isCopyableAttachment({ ...ok, mimeType: "application/x-msdownload" })).toBe(false);
    expect(isCopyableAttachment({ ...ok, size: 0 })).toBe(false);
    expect(isCopyableAttachment({ ...ok, size: 500 * 1024 * 1024 })).toBe(false);
  });
});

describe("sniffImageMime", () => {
  it("erkennt Bildtypen am Inhalt statt an Discords Angabe", async () => {
    const { sniffImageMime } = await import("@/lib/server/discord-attachments");
    expect(sniffImageMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe("image/png");
    expect(sniffImageMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageMime(Buffer.from("GIF89a"))).toBe("image/gif");
    expect(sniffImageMime(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP")]))).toBe("image/webp");
    expect(sniffImageMime(Buffer.from("<html>"))).toBeNull();
  });
});

describe("replyDelivery", () => {
  const user = "123456789012345678";
  const bot = "999999999999999999";

  it("Discord-Nachricht: echter Reply pingt den Autor", () => {
    const r = replyDelivery({ source: "DISCORD", authorDiscordId: user, discordMessageId: "111111111111111111" }, bot);
    expect(r.reply).toEqual({ messageReference: "111111111111111111", failIfNotExists: false });
    expect(r.prefix).toBe("");
    expect(r.allowedMentions).toEqual({ parse: [], users: [], repliedUser: true });
  });

  it("Web-Nachricht (vom Bot gepostet): Reply ohne Bot-Ping, Autor per Erwähnung", () => {
    const r = replyDelivery({ source: "WEB", authorDiscordId: user, discordMessageId: "222222222222222222" }, bot);
    expect(r.reply?.messageReference).toBe("222222222222222222");
    expect(r.prefix).toBe(`<@${user}> `);
    expect(r.allowedMentions).toEqual({ parse: [], users: [user], repliedUser: false });
  });

  it("ohne Discord-ID wird niemand gepingt", () => {
    const r = replyDelivery({ source: "WEB", authorDiscordId: null, discordMessageId: null });
    expect(r.reply).toBeUndefined();
    expect(r.prefix).toBe("");
    expect(r.allowedMentions.users).toEqual([]);
    expect(r.allowedMentions.repliedUser).toBe(false);
  });

  it("keine Antwort → keine Erwähnung", () => {
    expect(replyDelivery(null)).toEqual({ reply: undefined, prefix: "", allowedMentions: { parse: [], users: [], repliedUser: false } });
  });
});
