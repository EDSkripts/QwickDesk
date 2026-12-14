/** Wissenssuche für die eigene KI – reine Funktionen ohne Datenbank, damit testbar. */

/** Text in überlappende Abschnitte teilen, bevorzugt an Absätzen und Satzenden. */
export function chunkText(text: string, size = 800, overlap = 150): string[] {
  const clean = text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!clean) return [];
  if (clean.length <= size) return [clean];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);
    if (end < clean.length) {
      const window = clean.slice(start, end);
      const cut = Math.max(window.lastIndexOf("\n\n"), window.lastIndexOf("\n"), window.lastIndexOf(". "), window.lastIndexOf("! "), window.lastIndexOf("? "));
      if (cut > size * 0.5) end = start + cut + 1;
    }
    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
    // nicht mitten im Wort beginnen
    const space = clean.indexOf(" ", start);
    if (space !== -1 && space - start < 30) start = space + 1;
  }
  return chunks;
}

export function encodeVector(v: number[]): string {
  return Buffer.from(new Float32Array(v).buffer).toString("base64");
}

export function decodeVector(s: string): Float32Array {
  const buf = Buffer.from(s, "base64");
  return new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
}

export function cosine(a: ArrayLike<number>, b: ArrayLike<number>) {
  const n = Math.min(a.length, b.length);
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < n; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

const STOP = new Set("der die das und oder ein eine einer eines einem einen ist sind war wie was wer wo wann warum ich du er sie es wir ihr mir mich dir dich auf aus bei mit nach von vor zu zum zur im in an am für über unter nicht kein keine kann können muss gibt hat haben the and for you what how".split(" "));

function words(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9ß]{3,}/g)?.filter((w) => !STOP.has(w)) ?? [];
}

/** Anteil der Suchwörter, die im Text vorkommen (0–1). Ergänzt die Vektor-Suche um exakte Begriffe. */
export function keywordScore(question: string, text: string) {
  const q = [...new Set(words(question))];
  if (!q.length) return 0;
  const t = [...new Set(words(text))];
  // Gleicher Wortstamm: gemeinsamer Anfang von mind. 5 Buchstaben („installiere“ ↔ „installation“)
  const stem = (a: string, b: string) => {
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return i === a.length || i === b.length || i >= 5;
  };
  return q.filter((w) => t.some((x) => x === w || (x.length >= 4 && w.length >= 4 && stem(w, x)))).length / q.length;
}

export type ScoredChunk = { knowledgeId: string; title: string; sourceUrl: string | null; text: string; score: number };

/** Beste Abschnitte: höchstens k, ähnliche Doppelungen aus demselben Eintrag hintereinander bleiben erlaubt. */
export function topChunks<T extends { score: number }>(items: T[], k: number, minScore = 0.2): T[] {
  return [...items].sort((a, b) => b.score - a.score).filter((c) => c.score >= minScore).slice(0, k);
}
