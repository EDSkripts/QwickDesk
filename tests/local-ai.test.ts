import { afterEach, describe, expect, it, vi } from "vitest";
import { aiSchema } from "@/lib/bot/modules";
import { chunkText, cosine, decodeVector, encodeVector, keywordScore, topChunks } from "@/lib/ai/rag";
import { ticketAiBlockReason } from "@/lib/ai/ticket-rules";
import { enqueue, queueSize } from "@/lib/ai/queue";
import { buildLocalSystemPrompt } from "@/lib/ai/prompt";
import { hasModel, ollamaChat, OllamaModelMissingError, OllamaUnavailableError } from "@/lib/ai/ollama";

vi.mock("@/lib/ai/local", () => ({ askLocal: vi.fn() }));
vi.mock("@/lib/ai/claude", () => ({ askClaude: vi.fn() }));
vi.mock("@/lib/ai/api-key", () => ({ AI_KEY_SETTING: "ai.apiKey", getAiApiKey: vi.fn(async () => "sk-ant-test") }));

const cfg = aiSchema.parse({});

describe("Eigene KI: Einstellungen", () => {
  it("ältere gespeicherte Konfiguration bleibt bei Claude und bekommt sinnvolle Standardwerte", () => {
    const c = aiSchema.parse({ name: "Bot", model: "claude-haiku-5-5" });
    expect(c.provider).toBe("claude");
    expect(c.localModel).toBe("qwen2.5:7b-instruct");
    expect(c.ticketReply).toBe(false);
    expect(c.applicationDm).toBe(false);
  });
  it("lehnt Modellnamen mit Sonderzeichen ab", () => {
    expect(aiSchema.safeParse({ localModel: "qwen; rm -rf /" }).success).toBe(false);
    expect(aiSchema.safeParse({ localModel: "library/qwen2.5:7b-instruct" }).success).toBe(true);
  });
});

describe("Wissenssuche", () => {
  it("teilt lange Texte in überlappende Abschnitte und kurze gar nicht", () => {
    expect(chunkText("Kurzer Text.")).toEqual(["Kurzer Text."]);
    const long = Array.from({ length: 40 }, (_, i) => `Satz Nummer ${i} erklärt etwas Wichtiges über Mods.`).join(" ");
    const parts = chunkText(long, 300, 60);
    expect(parts.length).toBeGreaterThan(3);
    expect(parts.every((p) => p.length <= 300)).toBe(true);
    expect(parts.join(" ")).toContain("Satz Nummer 39");
    expect(chunkText("   ")).toEqual([]);
  });
  it("speichert Vektoren verlustarm als Base64", () => {
    const v = [0.25, -1.5, 3, 0];
    expect([...decodeVector(encodeVector(v))]).toEqual(v);
  });
  it("Kosinus-Ähnlichkeit", () => {
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosine([0, 0], [1, 1])).toBe(0);
  });
  it("Stichwort-Treffer ignoriert Füllwörter und erkennt Wortstämme", () => {
    expect(keywordScore("Wie installiere ich die Mods?", "Installation der Mods: Ordner /mods")).toBeGreaterThan(0.5);
    expect(keywordScore("Wie ist das Wetter?", "Installation der Mods")).toBe(0);
  });
  it("nimmt die besten k Abschnitte über der Mindestschwelle", () => {
    const r = topChunks([{ score: 0.1 }, { score: 0.9 }, { score: 0.5 }, { score: 0.7 }], 2, 0.3);
    expect(r.map((x) => x.score)).toEqual([0.9, 0.7]);
  });
  it("lokaler Prompt enthält nur die übergebenen Abschnitte und die Modus-Regeln", () => {
    const p = buildLocalSystemPrompt(cfg, [{ title: "FAQ", sourceUrl: null, text: "Mods kommen nach /mods." }], "ticket");
    expect(p).toContain("Mods kommen nach /mods.");
    expect(p).toContain("Support-Ticket");
    expect(buildLocalSystemPrompt(cfg, [], "bewerbung")).toContain("keine Zu- oder Absage");
    expect(buildLocalSystemPrompt(cfg, [])).toContain("kein passendes Wissen");
  });
});

describe("Tickets: wann die KI antwortet", () => {
  const c = { ticketReply: true, ticketCategoryIds: [] as string[], ticketMaxReplies: 3 };
  const t = { status: "OPEN", assigneeId: null, categoryId: "cat1", staffMessages: 0, aiReplies: 0 };
  it("antwortet in offenen, unbearbeiteten Tickets", () => expect(ticketAiBlockReason(t, c)).toBeNull());
  it("schweigt, sobald das Team schreibt oder übernimmt", () => {
    expect(ticketAiBlockReason({ ...t, staffMessages: 1 }, c)).toBe("team");
    expect(ticketAiBlockReason({ ...t, assigneeId: "u1" }, c)).toBe("team");
  });
  it("respektiert Schalter, Kategorien, Status und Limit", () => {
    expect(ticketAiBlockReason(t, { ...c, ticketReply: false })).toBe("aus");
    expect(ticketAiBlockReason(t, { ...c, ticketCategoryIds: ["cat2"] })).toBe("kategorie");
    expect(ticketAiBlockReason({ ...t, status: "CLOSED" }, c)).toBe("geschlossen");
    expect(ticketAiBlockReason({ ...t, aiReplies: 3 }, c)).toBe("limit");
  });
});

describe("Warteschlange", () => {
  it("arbeitet nacheinander ab und meldet die Position", async () => {
    const order: number[] = [];
    const slow = (n: number, ms: number) => () => new Promise<number>((r) => setTimeout(() => { order.push(n); r(n); }, ms));
    const a = enqueue(slow(1, 30));
    const b = enqueue(() => Promise.reject(new Error("kaputt")));
    const c = enqueue(slow(3, 1));
    expect([a.ahead, b.ahead, c.ahead]).toEqual([0, 1, 2]);
    await expect(b.result).rejects.toThrow("kaputt");
    expect(await c.result).toBe(3);
    expect(order).toEqual([1, 3]);
    expect(queueSize()).toBe(0);
  });
});

describe("Ollama-Client", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("entfernt Denk-Blöcke und liest Token-Zahlen", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ message: { content: "<think>hmm</think>\nHallo!" }, prompt_eval_count: 120, eval_count: 8 }))));
    const r = await ollamaChat({ model: "m", messages: [{ role: "user", content: "hi" }], numCtx: 2048, temperature: 0.3, maxTokens: 100, timeoutMs: 1000 });
    expect(r).toMatchObject({ text: "Hallo!", input: 120, output: 8 });
  });
  it("unterscheidet fehlendes Modell und nicht erreichbaren Dienst", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "model 'x' not found, try pulling it first" }), { status: 404 })));
    await expect(ollamaChat({ model: "x", messages: [], numCtx: 2048, temperature: 0, maxTokens: 10, timeoutMs: 1000 })).rejects.toBeInstanceOf(OllamaModelMissingError);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    await expect(ollamaChat({ model: "x", messages: [], numCtx: 2048, temperature: 0, maxTokens: 10, timeoutMs: 1000 })).rejects.toBeInstanceOf(OllamaUnavailableError);
  });
  it("erkennt geladene Modelle auch ohne :latest", () => {
    const models = [{ name: "bge-m3:latest", sizeBytes: 1 }, { name: "qwen2.5:7b-instruct", sizeBytes: 1 }];
    expect(hasModel(models, "bge-m3")).toBe(true);
    expect(hasModel(models, "qwen2.5:7b-instruct")).toBe(true);
    expect(hasModel(models, "llama3.1:8b")).toBe(false);
  });
});

describe("Anbieter-Auswahl", () => {
  const input = { question: "Hallo?", askerName: "A", serverName: "S", channelName: "c" };
  const ok = (provider: "claude" | "local") => ({ text: provider, sources: [], refused: false, model: "m", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, webSearches: 0 }, provider, durationMs: 1, snippets: [] });

  it("nutzt die eigene KI und fällt bei Ausfall nur mit Schalter auf Claude zurück", async () => {
    const { askAssistant } = await import("@/lib/ai/assistant");
    const { askLocal } = await import("@/lib/ai/local");
    const { askClaude } = await import("@/lib/ai/claude");
    vi.mocked(askLocal).mockResolvedValueOnce(ok("local"));
    expect((await askAssistant({ ...cfg, provider: "local" }, input)).provider).toBe("local");

    vi.mocked(askLocal).mockRejectedValueOnce(new OllamaUnavailableError("aus"));
    await expect(askAssistant({ ...cfg, provider: "local", fallbackToClaude: false }, input)).rejects.toBeInstanceOf(OllamaUnavailableError);

    vi.mocked(askLocal).mockRejectedValueOnce(new OllamaUnavailableError("aus"));
    vi.mocked(askClaude).mockResolvedValueOnce(ok("claude"));
    const r = await askAssistant({ ...cfg, provider: "local", fallbackToClaude: true }, input);
    expect(r).toMatchObject({ provider: "claude", fellBack: true });

    vi.mocked(askClaude).mockResolvedValueOnce(ok("claude"));
    expect((await askAssistant(cfg, input)).provider).toBe("claude");
  });
});
