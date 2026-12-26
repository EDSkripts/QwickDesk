"use server";

import Anthropic from "@anthropic-ai/sdk";
import { t, intlLocale } from "@/lib/i18n";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { encryptSecret } from "@/lib/server/crypto";
import { recordEvent } from "@/lib/server/events";
import { loadModule } from "@/lib/server/bot-modules";
import { AI_KEY_SETTING, aiErrorMessage, askAssistant, estimateCostUsd, getAiApiKey } from "@/lib/ai/assistant";
import { fetchPageText, PageFetchError } from "@/lib/ai/fetch-page";

const ev = (summary: string, action: string, entityId: string) => ({ category: "bot" as const, module: "KI-Assistent", source: "WEB" as const, summary, audit: { action, entityType: "AiKnowledge", entityId } });

// ───────────── API-Schlüssel ─────────────

export const saveAiKey = secureAction("bot.configure", z.object({ apiKey: z.string().trim().min(20, "Schlüssel zu kurz").max(300) }), async ({ apiKey }, user) => {
  if (!apiKey.startsWith("sk-ant-")) throw new ActionError(t("Das sieht nicht nach einem Claude-API-Schlüssel aus (beginnt mit „sk-ant-“)."));
  try {
    await new Anthropic({ apiKey, maxRetries: 0, timeout: 15_000 }).models.list({ limit: 1 }); // kostenlos: prüft nur, ob der Schlüssel gilt
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new ActionError(t("Der Schlüssel wurde von Anthropic abgelehnt."));
    throw new ActionError(t("Anthropic war nicht erreichbar – bitte später erneut versuchen."));
  }
  await db.setting.upsert({ where: { key: AI_KEY_SETTING }, create: { key: AI_KEY_SETTING, value: { enc: encryptSecret(apiKey) }, updatedById: user.id }, update: { value: { enc: encryptSecret(apiKey) }, updatedById: user.id } });
  await recordEvent({ type: "ai_key_saved", actor: actorOf(user), ...ev(t("Claude-API-Schlüssel hinterlegt"), "update", AI_KEY_SETTING) });
  return { ok: true, message: t("Schlüssel geprüft und verschlüsselt gespeichert.") };
});

export const deleteAiKey = secureAction("bot.configure", z.object({}), async (_i, user) => {
  await db.setting.deleteMany({ where: { key: AI_KEY_SETTING } });
  await recordEvent({ type: "ai_key_deleted", actor: actorOf(user), ...ev(t("Claude-API-Schlüssel entfernt"), "delete", AI_KEY_SETTING) });
  return { ok: true, message: t("Schlüssel entfernt.") };
});

// ───────────── Wissensbasis ─────────────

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
  await recordEvent({ type: id ? "ai_knowledge_updated" : "ai_knowledge_created", actor: actorOf(user), ...ev(t("Wissen „{0}“ {1}", title, id ? "bearbeitet" : "angelegt"), id ? "update" : "create", k.id) });
  return { ok: true, message: t("Gespeichert.") };
});

export const importKnowledgeUrl = secureAction("bot.configure", z.object({ url: z.string().trim().url("Ungültige Adresse").max(500), title: z.string().trim().max(200).optional() }), async ({ url, title }, user) => {
  const page = await fetchPageText(url).catch((e) => { throw new ActionError(e instanceof PageFetchError ? e.message : t("Die Seite konnte nicht geladen werden.")); });
  const name = (title || page.title || new URL(page.url).hostname).slice(0, 200);
  const k = await db.aiKnowledge.create({ data: { title: name, content: page.text, sourceUrl: page.url, lastFetchedAt: new Date(), createdById: user.id } });
  await recordEvent({ type: "ai_knowledge_imported", actor: actorOf(user), ...ev(t("Wissen von Webseite übernommen: {0}", page.url), "create", k.id) });
  return { ok: true, message: t("„{0}“ übernommen ({1} Zeichen).", name, page.text.length.toLocaleString(intlLocale())) };
});

export const refreshKnowledge = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const k = await db.aiKnowledge.findUnique({ where: { id } });
  if (!k?.sourceUrl) throw new ActionError(t("Dieser Eintrag hat keine Webseite als Quelle."));
  const page = await fetchPageText(k.sourceUrl).catch((e) => { throw new ActionError(e instanceof PageFetchError ? e.message : t("Die Seite konnte nicht geladen werden.")); });
  await db.aiKnowledge.update({ where: { id }, data: { content: page.text, lastFetchedAt: new Date() } });
  await recordEvent({ type: "ai_knowledge_refreshed", actor: actorOf(user), report: false, ...ev(t("Wissen „{0}“ neu geladen", k.title), "update", id) });
  return { ok: true, message: t("Neu geladen.") };
});

export const toggleKnowledge = secureAction("bot.configure", z.object({ id: z.string(), enabled: z.boolean() }), async ({ id, enabled }) => {
  await db.aiKnowledge.update({ where: { id }, data: { enabled } });
  return { ok: true, message: enabled ? t("Eintrag aktiv.") : t("Eintrag pausiert.") };
});

export const deleteKnowledge = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const k = await db.aiKnowledge.delete({ where: { id } });
  await recordEvent({ type: "ai_knowledge_deleted", actor: actorOf(user), ...ev(t("Wissen „{0}“ gelöscht", k.title), "delete", id) });
  return { ok: true, message: t("Gelöscht.") };
});

// ───────────── Testfrage ─────────────

export const testAi = secureAction("bot.configure", z.object({ question: z.string().trim().min(3).max(1000) }), async ({ question }, user) => {
  if (!(await getAiApiKey())) throw new ActionError(t("Bitte zuerst einen Claude-API-Schlüssel hinterlegen."));
  const m = await loadModule("ai");
  try {
    const r = await askAssistant(m.config, { question, askerName: user.displayName, serverName: t("Dashboard-Test"), channelName: "test" });
    return { ok: true, data: { text: r.text, sources: r.sources, usage: r.usage, model: r.model, costUsd: estimateCostUsd(r.model, r.usage) } };
  } catch (e) {
    throw new ActionError(aiErrorMessage(e));
  }
});
