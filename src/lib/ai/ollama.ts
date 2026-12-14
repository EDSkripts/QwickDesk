/**
 * Schlanker Client für Ollama (eigene KI auf dem Server). Nur fetch, keine Zusatzpakete.
 * Adresse aus OLLAMA_URL (docker-compose: http://ollama:11434, lokal: http://127.0.0.1:11434).
 */

export class OllamaUnavailableError extends Error {}
export class OllamaModelMissingError extends Error {
  constructor(public model: string) { super(`Modell „${model}“ ist auf dem Server noch nicht geladen.`); }
}
export class OllamaTimeoutError extends Error {}

export function ollamaUrl() {
  return (process.env.OLLAMA_URL?.trim() || "http://127.0.0.1:11434").replace(/\/+$/, "");
}

async function call<T>(path: string, body: unknown, timeoutMs: number, model?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${ollamaUrl()}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) throw new OllamaTimeoutError("Das Modell hat zu lange gebraucht.");
    throw new OllamaUnavailableError(`Ollama nicht erreichbar (${ollamaUrl()}).`);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => null) as { error?: string } | null;
    const msg = err?.error ?? `HTTP ${res.status}`;
    if (res.status === 404 || /not found/i.test(msg)) throw new OllamaModelMissingError(model ?? "?");
    throw new Error(`Ollama: ${msg}`);
  }
  return res.json() as Promise<T>;
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export async function ollamaChat(opts: { model: string; messages: ChatMessage[]; numCtx: number; temperature: number; maxTokens: number; timeoutMs: number }) {
  const r = await call<{ message?: { content?: string }; prompt_eval_count?: number; eval_count?: number; done_reason?: string }>("/api/chat", {
    model: opts.model,
    messages: opts.messages,
    stream: false,
    keep_alive: "30m",
    options: { num_ctx: opts.numCtx, temperature: opts.temperature, num_predict: opts.maxTokens },
  }, opts.timeoutMs, opts.model);
  return {
    // Denkende Modelle (z. B. Qwen 3) schreiben ihre Überlegungen in <think>…</think> – nicht an Nutzer geben
    text: (r.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim(),
    input: r.prompt_eval_count ?? 0,
    output: r.eval_count ?? 0,
    truncated: r.done_reason === "length",
  };
}

export async function ollamaEmbed(model: string, input: string[], timeoutMs = 120_000): Promise<number[][]> {
  if (!input.length) return [];
  const r = await call<{ embeddings?: number[][] }>("/api/embed", { model, input, keep_alive: "30m" }, timeoutMs, model);
  if (!r.embeddings || r.embeddings.length !== input.length) throw new Error("Ollama: ungültige Embedding-Antwort");
  return r.embeddings;
}

export type OllamaModelInfo = { name: string; sizeBytes: number };

export async function ollamaModels(timeoutMs = 5_000): Promise<OllamaModelInfo[]> {
  const r = await call<{ models?: { name: string; size: number }[] }>("/api/tags", undefined, timeoutMs);
  return (r.models ?? []).map((m) => ({ name: m.name, sizeBytes: m.size }));
}

/** Ist das Modell geladen? Ollama ergänzt ohne Angabe „:latest“. */
export function hasModel(models: OllamaModelInfo[], name: string) {
  const want = name.includes(":") ? name : `${name}:latest`;
  return models.some((m) => m.name === want || m.name === name);
}

/** Modell herunterladen (kann bei 5 GB viele Minuten dauern). Ohne Stream: wartet bis fertig. */
export async function ollamaPull(model: string, timeoutMs = 60 * 60_000) {
  const r = await call<{ status?: string }>("/api/pull", { model, stream: false }, timeoutMs, model);
  if (r.status !== "success") throw new Error(`Ollama: Download von „${model}“ fehlgeschlagen (${r.status ?? "unbekannt"})`);
}
