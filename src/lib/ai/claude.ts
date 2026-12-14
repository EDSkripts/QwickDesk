/**
 * Anbieter Claude-API: beantwortet Fragen mit der ganzen Wissensbasis im System-Prompt (Prompt-Caching)
 * und – wenn eingeschaltet – mit Websuche (Anthropic-Server-Tools web_search/web_fetch).
 * - pause_turn (lange Websuche) wird fortgesetzt, Ablehnungen werden freundlich beantwortet.
 */
import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/server/db";
import { buildSystemPrompt, MODE_RULES, type Knowledge } from "./prompt";
import { AiNotConfiguredError, type AiConfig, type AskInput, type AskResult } from "./types";
import { getAiApiKey } from "./api-key";

export async function askClaude(c: AiConfig, input: AskInput, opts: { apiKey?: string | null; knowledge?: Knowledge[] } = {}): Promise<AskResult> {
  const started = Date.now();
  const apiKey = opts.apiKey ?? (await getAiApiKey());
  if (!apiKey) throw new AiNotConfiguredError("Es ist noch kein Claude-API-Schlüssel hinterlegt.");
  const knowledge = opts.knowledge ?? (await db.aiKnowledge.findMany({ where: { enabled: true }, orderBy: { createdAt: "asc" }, select: { id: true, title: true, content: true, sourceUrl: true } }));

  const client = new Anthropic({ apiKey, timeout: 120_000, maxRetries: 2 });
  const date = new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  const history = (input.history ?? []).filter((h) => h.content.trim()).map((h) => `[${h.author}]: ${h.content.slice(0, 600)}`).join("\n");
  const mode = input.mode ?? "frage";
  const userText = `<kontext>
Server: ${input.serverName} · Kanal: #${input.channelName} · Heute: ${date}${history ? `\nLetzte Nachrichten (älteste zuerst):\n${history}` : ""}${input.extraContext ? `\n${input.extraContext.slice(0, 6000)}` : ""}
</kontext>
${mode !== "frage" ? `\n<aufgabe>${MODE_RULES[mode]}</aufgabe>\n` : ""}
${mode === "bewerbung" ? "Nachricht/Anlass" : "Frage"} von ${input.askerName}:
${input.question.slice(0, 4000)}`;

  const domains = c.allowedDomains.map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "")).filter(Boolean);
  const tools: Anthropic.Beta.Messages.BetaToolUnion[] = c.webSearch
    ? [
        { type: "web_search_20260318", name: "web_search", max_uses: c.maxSearches, ...(domains.length ? { allowed_domains: domains } : {}) },
        { type: "web_fetch_20260318", name: "web_fetch", max_uses: c.maxSearches, ...(domains.length ? { allowed_domains: domains } : {}) },
      ]
    : [];
  const withFallback = c.model !== "claude-haiku-5-5"; // Haiku hat keinen serverseitigen Fallback

  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: userText }];
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, webSearches: 0 };
  let container: string | undefined;
  let response: Anthropic.Beta.Messages.BetaMessage | null = null;
  const parts: Anthropic.Beta.Messages.BetaContentBlock[] = [];

  for (let round = 0; round < 4; round++) {
    response = await client.beta.messages.create({
      model: c.model,
      max_tokens: 8000,
      thinking: { type: "adaptive" },
      output_config: { effort: c.effort },
      system: [{ type: "text", text: buildSystemPrompt(c, knowledge), cache_control: { type: "ephemeral" } }],
      messages,
      ...(tools.length ? { tools } : {}),
      ...(container ? { container } : {}),
      ...(withFallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
    });
    usage.input += response.usage.input_tokens;
    usage.output += response.usage.output_tokens;
    usage.cacheRead += response.usage.cache_read_input_tokens ?? 0;
    usage.cacheWrite += response.usage.cache_creation_input_tokens ?? 0;
    usage.webSearches += response.usage.server_tool_use?.web_search_requests ?? 0;
    if (response.container?.id) container = response.container.id;
    parts.push(...response.content);
    if (response.stop_reason !== "pause_turn") break;
    // Lange Websuche pausiert: Antwort unverändert anhängen und fortsetzen (keine „Weiter“-Nachricht)
    messages.push({ role: "assistant", content: response.content });
  }

  const refused = response?.stop_reason === "refusal";
  const sources = new Map<string, string>();
  let text = "";
  for (const b of parts) {
    if (b.type !== "text") continue;
    text += b.text;
    for (const cit of b.citations ?? []) {
      if ("url" in cit && typeof cit.url === "string" && !sources.has(cit.url)) sources.set(cit.url, ("title" in cit && typeof cit.title === "string" && cit.title) || cit.url);
    }
  }
  text = text.trim();
  if (refused) text = "Dazu kann ich leider nichts sagen. Wende dich bei Fragen gern über ein Support-Ticket an das Team.";
  else if (!text) text = response?.stop_reason === "pause_turn" ? "Die Suche hat zu lange gedauert – bitte stell die Frage noch einmal etwas genauer." : "Darauf habe ich gerade keine Antwort. Versuch es bitte mit einer anderen Formulierung.";
  return {
    text, sources: [...sources].slice(0, 3).map(([url, title]) => ({ url, title })), refused, model: response?.model ?? c.model, usage,
    provider: "claude", durationMs: Date.now() - started, snippets: [],
  };
}
