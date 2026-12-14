import { describe, expect, it } from "vitest";
import { visibleChannels } from "@/lib/chat";

describe("Chat-Sichtbarkeit", () => {
  it("zeigt öffentliche Kanäle und nur private, in denen man Mitglied ist", () => {
    expect(visibleChannels("u1")).toEqual({ archived: false, OR: [{ private: false }, { members: { some: { userId: "u1" } } }] });
  });
});
