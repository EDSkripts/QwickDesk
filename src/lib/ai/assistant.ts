/**
 * KI-Assistent: Einstiegspunkt für Bot (Discord) und Dashboard (Testfrage).
 * Wählt nach Einstellung den Anbieter:
 * - „claude“: Claude-API (siehe claude.ts)
 * - „local“:  eigene KI über Ollama (siehe local.ts), eine Anfrage nach der anderen (queue.ts),
 *             bei Ausfall optional Ausweich auf Claude.
 */
import Anthropic from "@anthropic-ai/sdk";
import { AI_MODELS } from "@/lib/bot/modules";
import { askClaude } from "./claude";
import { askLocal } from "./local";
import { getAiApiKey } from "./api-key";
import { OllamaModelMissingError, OllamaTimeoutError, OllamaUnavailableError } from "./ollama";
import { enqueue } from "./queue";
import type { Knowledge } from "./prompt";
import { AiNotConfiguredError, type AiConfig, type AskInput, type AskResult } from "./types";

export { buildSystemPrompt, type Knowledge } from "./prompt";
export { AI_KEY_SETTING, getAiApiKey } from "./api-key";
export { AiNotConfiguredError, type AiConfig, type AskInput, type AskResult } from "./types";

export type AskOptions = {
  apiKey?: string | null;
  knowledge?: Knowledge[];
  /** Wird aufgerufen, wenn die eigene KI noch andere Anfragen abarbeitet (ahead = Anzahl davor) */
  onQueued?: (ahead: number) => void;
};

const isLocalOutage = (e: unknown) => e instanceof OllamaUnavailableError || e instanceof OllamaModelMissingError || e instanceof OllamaTimeoutError;

export async function askAssistant(c: AiConfig, input: AskInput, opts: AskOptions = {}): Promise<AskResult> {
  if (c.provider !== "local") return askClaude(c, input, opts);
  const { ahead, result } = enqueue(() => askLocal(c, input));
  if (ahead > 0) opts.onQueued?.(ahead);
  try {
    return await result;
  } catch (e) {
    if (!c.fallbackToClaude || !isLocalOutage(e)) throw e;
    const apiKey = opts.apiKey ?? (await getAiApiKey());
    if (!apiKey) throw e;
    const r = await askClaude(c, input, { ...opts, apiKey });
    return { ...r, fellBack: true };
  }
}

/** Geschätzte Kosten in US-Dollar (Listenpreise je 1 Mio. Tokens, Websuche 10 $ je 1000 Suchen). Eigene KI = 0. */
export function estimateCostUsd(model: string, u: { input: number; output: number; cacheRead: number; cacheWrite: number; webSearches: number }) {
  const p = AI_MODELS[model as keyof typeof AI_MODELS];
  if (!p) return 0;
  return (u.input * p.input + u.cacheWrite * p.input * 1.25 + u.cacheRead * p.cacheRead + u.output * p.output) / 1_000_000 + u.webSearches * 0.01;
}

/** Fehlertext für Nutzer im Discord, ohne interne Details. */
export function aiErrorMessage(e: unknown) {
  if (e instanceof AiNotConfiguredError) return "Der KI-Assistent ist noch nicht eingerichtet.";
  if (e instanceof OllamaModelMissingError) return "Das KI-Modell wird gerade noch eingerichtet. Bitte versuch es später noch einmal.";
  if (e instanceof OllamaTimeoutError) return "Ich habe zu lange zum Nachdenken gebraucht – bitte stell die Frage etwas kürzer oder versuch es gleich noch einmal.";
  if (e instanceof OllamaUnavailableError) return "Der KI-Assistent ist gerade offline. Bitte versuch es gleich noch einmal oder öffne ein Support-Ticket.";
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return "Der KI-Assistent ist gerade nicht erreichbar (Zugang ungültig). Das Team wurde informiert.";
  if (e instanceof Anthropic.RateLimitError) return "Gerade kommen zu viele Fragen auf einmal – bitte versuch es in einer Minute noch einmal.";
  if (e instanceof Anthropic.APIConnectionError || e instanceof Anthropic.InternalServerError) return "Der KI-Dienst antwortet gerade nicht. Bitte versuch es gleich noch einmal.";
  return "Da ist etwas schiefgelaufen. Das Team wurde informiert.";
}
