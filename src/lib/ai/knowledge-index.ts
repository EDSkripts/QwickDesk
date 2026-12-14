/**
 * Wissensbasis für die eigene KI: Einträge in Abschnitte teilen, per Ollama einbetten (Vektor)
 * und zu einer Frage die passendsten Abschnitte finden. Die Wissensbasis ist klein → Suche im Speicher.
 */
import { db } from "@/lib/server/db";
import { ollamaEmbed } from "./ollama";
import { chunkText, cosine, decodeVector, encodeVector, keywordScore, topChunks, type ScoredChunk } from "./rag";

/** Einen Eintrag (neu) indizieren. Deaktivierte oder gelöschte Einträge verlieren ihre Abschnitte. */
export async function indexKnowledge(knowledgeId: string, embedModel: string) {
  const k = await db.aiKnowledge.findUnique({ where: { id: knowledgeId } });
  if (!k || !k.enabled) {
    await db.aiKnowledgeChunk.deleteMany({ where: { knowledgeId } });
    invalidate();
    return 0;
  }
  const parts = chunkText(`${k.title}\n\n${k.content}`);
  const vectors: number[][] = [];
  for (let i = 0; i < parts.length; i += 16) vectors.push(...(await ollamaEmbed(embedModel, parts.slice(i, i + 16))));
  await db.$transaction([
    db.aiKnowledgeChunk.deleteMany({ where: { knowledgeId } }),
    db.aiKnowledgeChunk.createMany({ data: parts.map((text, idx) => ({ knowledgeId, idx, text, embedding: encodeVector(vectors[idx]), embedModel })) }),
  ]);
  invalidate();
  return parts.length;
}

/** Alles neu indizieren (z. B. nach Wechsel des Embedding-Modells). */
export async function reindexAll(embedModel: string) {
  const all = await db.aiKnowledge.findMany({ select: { id: true } });
  let chunks = 0;
  for (const k of all) chunks += await indexKnowledge(k.id, embedModel);
  return { entries: all.length, chunks };
}

/** Wie viele aktive Einträge sind mit diesem Modell indiziert? */
export async function indexStatus(embedModel: string) {
  const [entries, indexed, chunks] = await Promise.all([
    db.aiKnowledge.count({ where: { enabled: true } }),
    db.aiKnowledge.count({ where: { enabled: true, chunks: { some: { embedModel } } } }),
    db.aiKnowledgeChunk.count({ where: { embedModel, knowledge: { enabled: true } } }),
  ]);
  return { entries, indexed, chunks };
}

type CachedChunk = { knowledgeId: string; title: string; sourceUrl: string | null; text: string; vec: Float32Array };
let cache: { model: string; at: number; chunks: CachedChunk[] } | null = null;
function invalidate() { cache = null; }

async function loadChunks(embedModel: string) {
  if (cache && cache.model === embedModel && Date.now() - cache.at < 60_000) return cache.chunks;
  const rows = await db.aiKnowledgeChunk.findMany({
    where: { embedModel, knowledge: { enabled: true } },
    select: { knowledgeId: true, text: true, embedding: true, knowledge: { select: { title: true, sourceUrl: true } } },
  });
  const chunks = rows.map((r) => ({ knowledgeId: r.knowledgeId, title: r.knowledge.title, sourceUrl: r.knowledge.sourceUrl, text: r.text, vec: decodeVector(r.embedding) }));
  cache = { model: embedModel, at: Date.now(), chunks };
  return chunks;
}

/**
 * Passende Abschnitte zur Frage. Vektor-Ähnlichkeit + Stichwort-Bonus.
 * Ohne Index oder wenn das Embedding scheitert: reine Stichwortsuche über die Einträge.
 */
export async function retrieve(question: string, embedModel: string, k: number): Promise<ScoredChunk[]> {
  const chunks = await loadChunks(embedModel);
  if (chunks.length) {
    try {
      const [q] = await ollamaEmbed(embedModel, [question.slice(0, 2000)], 60_000);
      return topChunks(chunks.map((c) => ({
        knowledgeId: c.knowledgeId, title: c.title, sourceUrl: c.sourceUrl, text: c.text,
        score: cosine(q, c.vec) + 0.15 * keywordScore(question, `${c.title} ${c.text}`),
      })), k, 0.3);
    } catch { /* weiter mit Stichwortsuche */ }
  }
  const entries = await db.aiKnowledge.findMany({ where: { enabled: true }, select: { id: true, title: true, content: true, sourceUrl: true } });
  const scored = entries.flatMap((e) => chunkText(e.content).map((text) => ({
    knowledgeId: e.id, title: e.title, sourceUrl: e.sourceUrl, text, score: keywordScore(question, `${e.title} ${text}`),
  })));
  return topChunks(scored, k, 0.15);
}
