import type { ModuleConfig } from "@/lib/bot/modules";
import type { AiMode } from "./prompt";

export type AiConfig = ModuleConfig<"ai">;

export type AskInput = {
  question: string;
  askerName: string;
  serverName: string;
  channelName: string;
  /** Letzte Nachrichten im Kanal/Ticket, älteste zuerst */
  history?: { author: string; content: string }[];
  /** frage (Standard), ticket oder bewerbung – steuert die Anweisungen */
  mode?: AiMode;
  /** Zusätzlicher Kontext, z. B. Ticket-Kategorie und Formularangaben oder Bewerbungsstand */
  extraContext?: string;
};

export type AskResult = {
  text: string;
  sources: { title: string; url: string }[];
  refused: boolean;
  model: string;
  usage: { input: number; output: number; cacheRead: number; cacheWrite: number; webSearches: number };
  provider: "claude" | "local";
  durationMs: number;
  /** Bei der eigenen KI: verwendete Wissens-Abschnitte (Titel + Trefferwert) */
  snippets: { title: string; score: number }[];
  /** Eigene KI ausgefallen, Claude hat übernommen */
  fellBack?: boolean;
};

export class AiNotConfiguredError extends Error {}
