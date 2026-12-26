import { intlLocale, t, getBotLocale } from "@/lib/i18n";
/**
 * KI-Assistent (Claude API): beantwortet Fragen aus dem Discord mit der eigenen Wissensbasis
 * und – wenn eingeschaltet – mit Websuche (Anthropic-Server-Tools web_search/web_fetch).
 *
 * - Der API-Schlüssel liegt verschlüsselt in der Tabelle Setting (Schlüssel „ai.apiKey“) oder in ANTHROPIC_API_KEY.
 * - Anweisungen + Wissen stehen unverändert im System-Prompt (Prompt-Caching); Veränderliches (Datum, Kanalverlauf, Frage) in der Nutzernachricht.
 * - pause_turn (lange Websuche) wird fortgesetzt, Ablehnungen werden freundlich beantwortet.
 * Gemeinsam genutzt von Bot (Discord) und Dashboard (Testfrage).
 */
import Anthropic from "@anthropic-ai/sdk";
import { db } from "@/lib/server/db";
import { decryptSecret } from "@/lib/server/crypto";
import { AI_MODELS, type ModuleConfig } from "@/lib/bot/modules";
import { buildSystemPrompt, type Knowledge } from "./prompt";

export { buildSystemPrompt, type Knowledge };

export type AiConfig = ModuleConfig<"ai">;
export const AI_KEY_SETTING = "ai.apiKey";

export async function getAiApiKey(): Promise<string | null> {
  const row = await db.setting.findUnique({ where: { key: AI_KEY_SETTING } });
  const enc = (row?.value as { enc?: string } | null)?.enc;
  if (enc) {
    try { return decryptSecret(enc); } catch { /* Schlüssel nicht entschlüsselbar → Umgebungsvariable versuchen */ }
  }
  return process.env.ANTHROPIC_API_KEY?.trim() || null;
}

export type AskInput = {
  question: string;
  askerName: string;
  serverName: string;
  channelName: string;
  /** Letzte Nachrichten im Kanal, älteste zuerst */
  history?: { author: string; content: string }[];
};

export type AskResult = {
  text: string;
  sources: { title: string; url: string }[];
  refused: boolean;
  model: string;
  usage: { input: number; output: number; cacheRead: number; cacheWrite: number; webSearches: number };
};

export class AiNotConfiguredError extends Error {}

export async function askAssistant(c: AiConfig, input: AskInput, opts: { apiKey?: string | null; knowledge?: Knowledge[] } = {}): Promise<AskResult> {
  const apiKey = opts.apiKey ?? (await getAiApiKey());
  if (!apiKey) throw new AiNotConfiguredError(t("Es ist noch kein Claude-API-Schlüssel hinterlegt."));
  const knowledge = opts.knowledge ?? (await db.aiKnowledge.findMany({ where: { enabled: true }, orderBy: { createdAt: "asc" }, select: { id: true, title: true, content: true, sourceUrl: true } }));

  const client = new Anthropic({ apiKey, timeout: 120_000, maxRetries: 2 });
  const date = new Date().toLocaleDateString(intlLocale(), { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  const history = (input.history ?? []).filter((h) => h.content.trim()).map((h) => `[${h.author}]: ${h.content.slice(0, 600)}`).join("\n");
  const userText = getBotLocale() === "de" ? `<kontext>
Server: ${input.serverName} · Kanal: #${input.channelName} · Heute: ${date}${history ? `\nLetzte Nachrichten im Kanal (älteste zuerst):\n${history}` : ""}
</kontext>

Frage von ${input.askerName}:
${input.question.slice(0, 4000)}` : `<context>
Server: ${input.serverName} · Channel: #${input.channelName} · Today: ${date}${history ? `\nLatest messages in the channel (oldest first):\n${history}` : ""}
</context>

Question from ${input.askerName}:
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
  if (refused) text = t("Dazu kann ich leider nichts sagen. Wende dich bei Fragen gern über ein Support-Ticket an das Team.");
  else if (!text) text = response?.stop_reason === "pause_turn" ? t("Die Suche hat zu lange gedauert – bitte stell die Frage noch einmal etwas genauer.") : t("Darauf habe ich gerade keine Antwort. Versuch es bitte mit einer anderen Formulierung.");
  return { text, sources: [...sources].slice(0, 3).map(([url, title]) => ({ url, title })), refused, model: response?.model ?? c.model, usage };
}

/** Geschätzte Kosten in US-Dollar (Listenpreise je 1 Mio. Tokens, Websuche 10 $ je 1000 Suchen). */
export function estimateCostUsd(model: string, u: { input: number; output: number; cacheRead: number; cacheWrite: number; webSearches: number }) {
  const p = AI_MODELS[model as keyof typeof AI_MODELS] ?? AI_MODELS["claude-opus-5-5"];
  return (u.input * p.input + u.cacheWrite * p.input * 1.25 + u.cacheRead * p.cacheRead + u.output * p.output) / 1_000_000 + u.webSearches * 0.01;
}

/** Fehlertext für Nutzer im Discord, ohne interne Details. */
export function aiErrorMessage(e: unknown) {
  if (e instanceof AiNotConfiguredError) return t("Der KI-Assistent ist noch nicht eingerichtet.");
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return t("Der KI-Assistent ist gerade nicht erreichbar (Zugang ungültig). Das Team wurde informiert.");
  if (e instanceof Anthropic.RateLimitError) return t("Gerade kommen zu viele Fragen auf einmal – bitte versuch es in einer Minute noch einmal.");
  if (e instanceof Anthropic.APIConnectionError || e instanceof Anthropic.InternalServerError) return t("Der KI-Dienst antwortet gerade nicht. Bitte versuch es gleich noch einmal.");
  return t("Da ist etwas schiefgelaufen. Das Team wurde informiert.");
}
