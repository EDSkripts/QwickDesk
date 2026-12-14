import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { maskSecret } from "@/lib/server/crypto";
import { AI_KEY_SETTING, estimateCostUsd, getAiApiKey } from "@/lib/ai/assistant";
import { ModuleHeader } from "../ui";
import { AiEditor } from "./editor";

export const metadata: Metadata = { title: "KI-Assistent" };

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000);

export default async function AiPage() {
  const since = daysAgo(30);
  const [m, { channels, roles }, keyRow, knowledge, byModel, recent] = await Promise.all([
    loadModule("ai"),
    loadGuildCache(),
    db.setting.findUnique({ where: { key: AI_KEY_SETTING } }),
    db.aiKnowledge.findMany({ orderBy: { createdAt: "asc" } }),
    db.aiChatLog.groupBy({ by: ["model"], where: { createdAt: { gte: since } }, _count: true, _sum: { inputTokens: true, outputTokens: true, cacheReadTokens: true, cacheWriteTokens: true, webSearches: true } }),
    db.aiChatLog.findMany({ orderBy: { createdAt: "desc" }, take: 15 }),
  ]);
  const key = await getAiApiKey().catch(() => null);
  const stats = byModel.reduce((a, g) => {
    const u = { input: g._sum.inputTokens ?? 0, output: g._sum.outputTokens ?? 0, cacheRead: g._sum.cacheReadTokens ?? 0, cacheWrite: g._sum.cacheWriteTokens ?? 0, webSearches: g._sum.webSearches ?? 0 };
    return { questions: a.questions + g._count, tokens: a.tokens + u.input + u.output + u.cacheRead + u.cacheWrite, searches: a.searches + u.webSearches, costUsd: a.costUsd + estimateCostUsd(g.model, u) };
  }, { questions: 0, tokens: 0, searches: 0, costUsd: 0 });

  return (
    <>
      <ModuleHeader moduleKey="ai" enabled={m.enabled} />
      <AiEditor
        initial={m.config} channels={channels} roles={roles}
        keyStatus={{ masked: key ? maskSecret(key) : null, fromEnv: !keyRow && !!key }}
        knowledge={knowledge.map((k) => ({ id: k.id, title: k.title, content: k.content, sourceUrl: k.sourceUrl, enabled: k.enabled, updatedAt: k.updatedAt.toISOString(), lastFetchedAt: k.lastFetchedAt?.toISOString() ?? null }))}
        stats={stats}
        recent={recent.map((r) => ({ id: r.id, user: r.discordUserTag, question: r.question, answer: r.answer, error: r.error, createdAt: r.createdAt.toISOString() }))}
      />
    </>
  );
}
