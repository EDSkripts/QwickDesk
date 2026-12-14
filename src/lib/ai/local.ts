/**
 * Anbieter „Eigene KI“: Open-Source-Modell über Ollama auf dem eigenen Server.
 * Kleine Modelle auf CPU → nur die passenden Wissens-Abschnitte und ein kurzer Verlauf gehen in den Prompt.
 */
import { retrieve } from "./knowledge-index";
import { ollamaChat } from "./ollama";
import { buildLocalSystemPrompt } from "./prompt";
import type { AiConfig, AskInput, AskResult } from "./types";

export async function askLocal(c: AiConfig, input: AskInput): Promise<AskResult> {
  const started = Date.now();
  const mode = input.mode ?? "frage";
  // Für die Suche zählt die Frage selbst plus etwas Ticket-/Bewerbungskontext
  const searchText = `${input.question}\n${(input.extraContext ?? "").slice(0, 500)}`;
  const snippets = await retrieve(searchText, c.embedModel, c.knowledgeChunks);

  const date = new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  // Verlauf knapp halten: jedes Token kostet auf der CPU Zeit
  const history = (input.history ?? []).filter((h) => h.content.trim()).slice(-8).map((h) => `[${h.author}]: ${h.content.slice(0, 400)}`).join("\n");
  const user = `Kontext: Server ${input.serverName} · Kanal #${input.channelName} · Heute ${date}${history ? `\nLetzte Nachrichten (älteste zuerst):\n${history}` : ""}${input.extraContext ? `\n${input.extraContext.slice(0, 2500)}` : ""}

${mode === "bewerbung" ? "Anlass" : "Nachricht"} von ${input.askerName}:
${input.question.slice(0, 2000)}`;

  const r = await ollamaChat({
    model: c.localModel,
    messages: [
      { role: "system", content: buildLocalSystemPrompt(c, snippets, mode) },
      { role: "user", content: user },
    ],
    numCtx: c.numCtx,
    temperature: c.temperature,
    maxTokens: Math.ceil(c.maxAnswerChars / 2.5),
    timeoutMs: c.localTimeoutSec * 1000,
  });

  let text = r.text.replace(/@(everyone|here)/g, "@​$1");
  if (!text) text = "Darauf habe ich gerade keine Antwort. Versuch es bitte mit einer anderen Formulierung oder öffne ein Support-Ticket.";
  if (text.length > c.maxAnswerChars + 200) text = `${text.slice(0, c.maxAnswerChars)}…`;

  const urls = new Map<string, string>();
  for (const s of snippets) if (s.sourceUrl && !urls.has(s.sourceUrl)) urls.set(s.sourceUrl, s.title);
  return {
    text,
    sources: [...urls].slice(0, 3).map(([url, title]) => ({ url, title })),
    refused: false,
    model: c.localModel,
    usage: { input: r.input, output: r.output, cacheRead: 0, cacheWrite: 0, webSearches: 0 },
    provider: "local",
    durationMs: Date.now() - started,
    snippets: snippets.map((s) => ({ title: s.title, score: Math.round(s.score * 100) / 100 })),
  };
}
