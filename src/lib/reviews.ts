/** Gemeinsame Helfer für Bewertungen – genutzt von Dashboard und Bot. */
export const reviewNo = (n: number) => `#${n}`;

/** ★★★★☆ */
export const stars = (rating: number) => "★".repeat(Math.max(0, Math.min(5, rating))) + "☆".repeat(5 - Math.max(0, Math.min(5, rating)));

/** Durchschnitt (eine Nachkommastelle) und Verteilung 5→1 */
export function reviewSummary(ratings: number[]) {
  const count = ratings.length;
  const avg = count ? Math.round((ratings.reduce((a, b) => a + b, 0) / count) * 10) / 10 : null;
  const dist = [5, 4, 3, 2, 1].map((s) => ({ stars: s, count: ratings.filter((r) => r === s).length }));
  return { count, avg, dist };
}

export const fmtAvg = (avg: number | null) => (avg === null ? "–" : avg.toFixed(1).replace(".", ","));

/** Farbe des Bewertungs-Embeds: grün (4–5), gelb (3), rot (1–2) */
export const ratingColor = (r: number) => (r >= 4 ? 0x2fc77a : r === 3 ? 0xf5a524 : 0xf0525f);

export const RATING_LABEL: Record<number, string> = { 1: "Schlecht", 2: "Geht so", 3: "Okay", 4: "Gut", 5: "Hervorragend" };
