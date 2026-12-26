import type { RESTPostAPIChatInputApplicationCommandsJSONBody } from "discord.js";
import { translate } from "@/lib/i18n";

/**
 * Slash-Befehle zweisprachig: Im Code stehen sie auf Deutsch. Bei Discord registriert werden englische
 * Namen und Beschreibungen, dazu die deutschen als Übersetzung – Discord zeigt sie je nach App-Sprache.
 * Im Programm (commandName, getString …) gelten immer die englischen Namen.
 */
const NAMES: Record<string, string> = {
  "bewerbung": "apply",
  "bewerbung-status": "application-status",
  "termin": "events",
  "umfrage": "poll",
  "frage": "ask",
  "vorschlag": "suggest",
  "grund": "reason",
  "nutzer": "user",
  "tage": "days",
  "liste": "list",
  "erstellen": "create",
  "titel": "title",
  "verantwortlich": "assignee",
  "prioritaet": "priority",
  "erledigt": "done",
  "aufgabe": "task",
  "antworten": "answers",
  "dauer": "duration",
  "mehrfach": "multiple",
  "kanal": "channel",
  "zweck": "purpose",
  "loeschen_tage": "delete_days",
  "nutzer_id": "user_id",
  "anzahl": "amount",
  "nummer": "number"
};

type Node = { name: string; description?: string; options?: unknown[]; choices?: unknown[]; name_localizations?: unknown; description_localizations?: unknown };

function node<T extends Node>(n: T, isOption = false): T {
  // „frage“ ist als Befehl /ask, als Feld „question“
  const name = isOption && n.name === "frage" ? "question" : NAMES[n.name] ?? n.name;
  return {
    ...n, name,
    ...(name !== n.name ? { name_localizations: { de: n.name } } : {}),
    ...(n.description ? { description: translate("en", n.description).slice(0, 100), description_localizations: { de: n.description } } : {}),
    ...(n.options ? { options: (n.options as Node[]).map((o) => node(o, true)) } : {}),
    ...(n.choices ? { choices: (n.choices as { name: string; value: unknown }[]).map((c) => ({ ...c, name: translate("en", c.name), name_localizations: { de: c.name } })) } : {}),
  };
}

export const localize = <T extends RESTPostAPIChatInputApplicationCommandsJSONBody>(cmd: T): T => node(cmd as unknown as Node) as unknown as T;
