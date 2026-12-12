import { describe, expect, it } from "vitest";
import { fmtAvg, ratingColor, reviewSummary, stars } from "@/lib/reviews";
import { parseModuleConfig } from "@/lib/bot/modules";

describe("Bewertungen", () => {
  it("rechnet Durchschnitt und Verteilung", () => {
    const s = reviewSummary([5, 5, 4, 3, 1]);
    expect(s.count).toBe(5);
    expect(s.avg).toBe(3.6);
    expect(fmtAvg(s.avg)).toBe("3,6");
    expect(s.dist).toEqual([{ stars: 5, count: 2 }, { stars: 4, count: 1 }, { stars: 3, count: 1 }, { stars: 2, count: 0 }, { stars: 1, count: 1 }]);
    expect(reviewSummary([]).avg).toBeNull();
    expect(fmtAvg(null)).toBe("–");
  });
  it("zeigt Sterne und Farben", () => {
    expect(stars(4)).toBe("★★★★☆");
    expect(stars(9)).toBe("★★★★★");
    expect(ratingColor(5)).not.toBe(ratingColor(1));
  });
  it("hat sinnvolle Standardwerte", () => {
    const c = parseModuleConfig("reviews", {});
    expect(c.channelId).toBeNull();
    expect(c.minLength).toBe(10);
    expect(c.allowEdit).toBe(true);
  });
});
