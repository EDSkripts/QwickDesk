"use server";

import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { encryptSecret } from "@/lib/server/crypto";
import { recordEvent } from "@/lib/server/events";
import { loadModule } from "@/lib/server/bot-modules";
import { AI_KEY_SETTING, aiErrorMessage, askAssistant, estimateCostUsd, getAiApiKey } from "@/lib/ai/assistant";
import { fetchPageText, PageFetchError } from "@/lib/ai/fetch-page";
import { indexKnowledge, reindexAll } from "@/lib/ai/knowledge-index";
import { ollamaPull, OllamaUnavailableError } from "@/lib/ai/ollama";
import { LOCAL_MODELS, EMBED_MODELS } from "@/lib/bot/modules";

const ev = (summary: string, action: string, entityId: string) => ({ category: "bot" as const, module: "KI-Assistent", source: "WEB" as const, summary, audit: { action, entityType: "AiKnowledge", entityId } });

// ───────────── API-Schlüssel ─────────────

export const saveAiKey = secureAction("bot.configure", z.object({ apiKey: z.string().trim().min(20, "Schlüssel zu kurz").max(300) }), async ({ apiKey }, user) => {
  if (!apiKey.startsWith("sk-ant-")) throw new ActionError("Das sieht nicht nach einem Claude-API-Schlüssel aus (beginnt mit „sk-ant-“).");
  try {
    await new Anthropic({ apiKey, maxRetries: 0, timeout: 15_000 }).models.list({ limit: 1 }); // kostenlos: prüft nur, ob der Schlüssel gilt
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new ActionError("Der Schlüssel wurde von Anthropic abgelehnt.");
    throw new ActionError("Anthropic war nicht erreichbar – bitte später erneut versuchen.");
  }
  await db.setting.upsert({ where: { key: AI_KEY_SETTING }, create: { key: AI_KEY_SETTING, value: { enc: encryptSecret(apiKey) }, updatedById: user.id }, update: { value: { enc: encryptSecret(apiKey) }, updatedById: user.id } });
  await recordEvent({ type: "ai_key_saved", actor: actorOf(user), ...ev("Claude-API-Schlüssel hinterlegt", "update", AI_KEY_SETTING) });
  return { ok: true, message: "Schlüssel geprüft und verschlüsselt gespeichert." };
});

export const deleteAiKey = secureAction("bot.configure", z.object({}), async (_i, user) => {
  await db.setting.deleteMany({ where: { key: AI_KEY_SETTING } });
  await recordEvent({ type: "ai_key_deleted", actor: actorOf(user), ...ev("Claude-API-Schlüssel entfernt", "delete", AI_KEY_SETTING) });
  return { ok: true, message: "Schlüssel entfernt." };
});

// ───────────── Wissensbasis ─────────────

/** Für die eigene KI: Eintrag sofort neu einbetten. Schlägt still fehl (z. B. Ollama aus) → Hinweis im Text. */
async function reindex(id: string) {
  const m = await loadModule("ai");
  if (m.config.provider !== "local") return "";
  try {
    await indexKnowledge(id, m.config.embedModel);
    return " Für die eigene KI indiziert.";
  } catch {
    return " Hinweis: Für die eigene KI konnte der Eintrag noch nicht indiziert werden (Modell bereit?).";
  }
}

const knowledgeInput = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2, "Titel fehlt").max(200),
  content: z.string().trim().min(10, "Bitte etwas mehr Text eingeben").max(60_000),
  enabled: z.boolean().default(true),
});

export const saveKnowledge = secureAction("bot.configure", knowledgeInput, async ({ id, title, content, enabled }, user) => {
  const k = id
    ? await db.aiKnowledge.update({ where: { id }, data: { title, content, enabled } })
    : await db.aiKnowledge.create({ data: { title, content, enabled, createdById: user.id } });
  await recordEvent({ type: id ? "ai_knowledge_updated" : "ai_knowledge_created", actor: actorOf(user), ...ev(`Wissen „${title}“ ${id ? "bearbeitet" : "angelegt"}`, id ? "update" : "create", k.id) });
  return { ok: true, message: `Gespeichert.${await reindex(k.id)}` };
});

export const importKnowledgeUrl = secureAction("bot.configure", z.object({ url: z.string().trim().url("Ungültige Adresse").max(500), title: z.string().trim().max(200).optional() }), async ({ url, title }, user) => {
  const page = await fetchPageText(url).catch((e) => { throw new ActionError(e instanceof PageFetchError ? e.message : "Die Seite konnte nicht geladen werden."); });
  const name = (title || page.title || new URL(page.url).hostname).slice(0, 200);
  const k = await db.aiKnowledge.create({ data: { title: name, content: page.text, sourceUrl: page.url, lastFetchedAt: new Date(), createdById: user.id } });
  await recordEvent({ type: "ai_knowledge_imported", actor: actorOf(user), ...ev(`Wissen von Webseite übernommen: ${page.url}`, "create", k.id) });
  return { ok: true, message: `„${name}“ übernommen (${page.text.length.toLocaleString("de-DE")} Zeichen).${await reindex(k.id)}` };
});

export const refreshKnowledge = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const k = await db.aiKnowledge.findUnique({ where: { id } });
  if (!k?.sourceUrl) throw new ActionError("Dieser Eintrag hat keine Webseite als Quelle.");
  const page = await fetchPageText(k.sourceUrl).catch((e) => { throw new ActionError(e instanceof PageFetchError ? e.message : "Die Seite konnte nicht geladen werden."); });
  await db.aiKnowledge.update({ where: { id }, data: { content: page.text, lastFetchedAt: new Date() } });
  await recordEvent({ type: "ai_knowledge_refreshed", actor: actorOf(user), report: false, ...ev(`Wissen „${k.title}“ neu geladen`, "update", id) });
  return { ok: true, message: `Neu geladen.${await reindex(id)}` };
});

export const toggleKnowledge = secureAction("bot.configure", z.object({ id: z.string(), enabled: z.boolean() }), async ({ id, enabled }) => {
  await db.aiKnowledge.update({ where: { id }, data: { enabled } });
  return { ok: true, message: `${enabled ? "Eintrag aktiv." : "Eintrag pausiert."}${await reindex(id)}` };
});

export const deleteKnowledge = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const k = await db.aiKnowledge.delete({ where: { id } });
  await recordEvent({ type: "ai_knowledge_deleted", actor: actorOf(user), ...ev(`Wissen „${k.title}“ gelöscht`, "delete", id) });
  return { ok: true, message: "Gelöscht." };
});

// ───────────── Testfrage ─────────────

export const testAi = secureAction("bot.configure", z.object({ question: z.string().trim().min(3).max(1000) }), async ({ question }, user) => {
  const m = await loadModule("ai");
  if (m.config.provider === "claude" && !(await getAiApiKey())) throw new ActionError("Bitte zuerst einen Claude-API-Schlüssel hinterlegen.");
  try {
    const r = await askAssistant(m.config, { question, askerName: user.displayName, serverName: "Dashboard-Test", channelName: "test" });
    await db.aiChatLog.create({ data: {
      discordUserId: "dashboard", discordUserTag: user.displayName, channelId: "dashboard", question, answer: r.text.slice(0, 8000), model: r.model,
      inputTokens: r.usage.input, outputTokens: r.usage.output, cacheReadTokens: r.usage.cacheRead, cacheWriteTokens: r.usage.cacheWrite, webSearches: r.usage.webSearches,
      provider: r.provider, context: "test", durationMs: r.durationMs,
    } }).catch(() => undefined);
    return { ok: true, data: {
      text: r.text, sources: r.sources, usage: r.usage, model: r.model, costUsd: estimateCostUsd(r.model, r.usage),
      provider: r.provider, durationMs: r.durationMs, snippets: r.snippets, fellBack: !!r.fellBack,
    } };
  } catch (e) {
    throw new ActionError(aiErrorMessage(e));
  }
});

// ───────────── Eigene KI (Ollama) ─────────────

const modelName = z.string().trim().min(1).max(100).regex(/^[\w.:/-]+$/, "Ungültiger Modellname");
const pulling = new Set<string>();

/** Modell im Hintergrund herunterladen (mehrere GB, dauert Minuten). Status sieht man nach Neuladen der Seite. */
export const pullLocalModel = secureAction("bot.configure", z.object({ model: modelName }), async ({ model }, user) => {
  if (pulling.has(model)) return { ok: true, message: `„${model}“ wird bereits heruntergeladen.` };
  pulling.add(model);
  void ollamaPull(model)
    .then(() => recordEvent({ type: "ai_model_pulled", actor: actorOf(user), ...ev(`KI-Modell „${model}“ heruntergeladen`, "update", model) }))
    .catch((e) => recordEvent({ type: "ai_model_pull_failed", actor: actorOf(user), report: false, ...ev(`Download von „${model}“ fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`, "update", model) }))
    .finally(() => pulling.delete(model));
  const size = [...LOCAL_MODELS, ...EMBED_MODELS].find((x) => x.id === model);
  return { ok: true, message: `Download von „${model}“ gestartet${size && "ramGb" in size ? ` (ca. ${size.ramGb} GB)` : ""}. Das dauert einige Minuten – lade die Seite danach neu.` };
});

export const reindexKnowledge = secureAction("bot.configure", z.object({}), async () => {
  const m = await loadModule("ai");
  try {
    const r = await reindexAll(m.config.embedModel);
    return { ok: true, message: `${r.entries} Einträge in ${r.chunks} Abschnitte zerlegt und indiziert.` };
  } catch (e) {
    throw new ActionError(e instanceof OllamaUnavailableError ? "Die eigene KI (Ollama) ist nicht erreichbar." : aiErrorMessage(e));
  }
});
