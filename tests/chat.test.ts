import { describe, expect, it } from "vitest";
import { chatParts, extractMentions, mentionsEveryone } from "@/lib/chat";

describe("Team-Chat", () => {
  it("findet nur bekannte Erwähnungen", () => {
    expect(extractMentions("Hey @Enno und @unbekannt, mail@test.de", ["enno", "max"])).toEqual(["enno"]);
    expect(extractMentions("(@max) bitte", ["enno", "max"])).toEqual(["max"]);
  });
  it("erkennt @team", () => {
    expect(mentionsEveryone("@team Meeting um 20 Uhr")).toBe(true);
    expect(mentionsEveryone("teamwork")).toBe(false);
  });
  it("zerlegt Links, Code und Erwähnungen", () => {
    expect(chatParts("Siehe https://x.de/a und `server.cfg` @enno")).toEqual([
      { t: "text", v: "Siehe " }, { t: "link", v: "https://x.de/a" }, { t: "text", v: " und " }, { t: "code", v: "server.cfg" }, { t: "text", v: " " }, { t: "mention", v: "@enno" },
    ]);
    expect(chatParts("mail@test.de")).toEqual([{ t: "text", v: "mail@test.de" }]);
  });
});
