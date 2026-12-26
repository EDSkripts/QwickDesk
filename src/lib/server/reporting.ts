import type { Severity, SystemEvent } from "@/generated/prisma/client";
import { t as tt, intlLocale } from "@/lib/i18n";
import { db } from "./db";
import { scrubSensitive } from "./events";

/**
 * Auslieferung der WebhookQueue an DISCORD_WEBHOOK_URL.
 * - Claiming per bedingtem Update (mehrere Worker-Instanzen möglich, kein Doppelversand)
 * - Exponentielles Backoff, max. MAX_ATTEMPTS Versuche, danach DEAD
 * - Discord-Rate-Limits (429 + X-RateLimit-Header) werden respektiert
 */

const MAX_ATTEMPTS = 8;
const LOCK_MS = 60_000;

const SEVERITY_COLORS: Record<Severity, number> = {
  INFO: 0x3f90ff,
  SUCCESS: 0x22c55e,
  WARNING: 0xf59e0b,
  ERROR: 0xef4444,
  SECURITY: 0xa855f7,
};

const SOURCE_LABEL: Record<string, string> = {
  WEB: "Web Dashboard",
  DISCORD: "Discord",
  SYSTEM: "System",
  API: "API",
};

export function formatReportTime(date: Date, timeZone = "Europe/Berlin") {
  const d = new Intl.DateTimeFormat(intlLocale(), { timeZone, day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
  const t = new Intl.DateTimeFormat(intlLocale(), { timeZone, hour: "2-digit", minute: "2-digit" }).format(date);
  return tt("{0} – {1} Uhr", d, t);
}

export function buildReportEmbed(event: SystemEvent, appName = "QwickDesk") {
  const extra = (event.fields as { name: string; value: string; inline?: boolean }[]) ?? [];
  const fields = [
    { name: "Event", value: event.type.replace(/_/g, " "), inline: true },
    { name: tt("Modul"), value: event.module, inline: true },
    { name: tt("Benutzer"), value: event.actorLabel, inline: true },
    ...extra.slice(0, 15).map((f) => ({ name: f.name.slice(0, 256), value: scrubSensitive(f.value).slice(0, 1024) || "—", inline: f.inline ?? true })),
    { name: tt("Zeitpunkt"), value: formatReportTime(event.createdAt), inline: true },
    { name: tt("Quelle"), value: SOURCE_LABEL[event.source] ?? event.source, inline: true },
    { name: "Status", value: event.result, inline: true },
  ];
  return {
    title: `${appName.toUpperCase()} – SYSTEM REPORT`,
    description: `**${scrubSensitive(event.summary).slice(0, 3800)}**`,
    color: SEVERITY_COLORS[event.severity],
    fields,
    footer: { text: `${appName} Reporting • ${event.category} • ${event.id}` },
    timestamp: event.createdAt.toISOString(),
  };
}

type SendResult = { ok: true } | { ok: false; retryAfterMs?: number; error: string; permanent?: boolean };

export type WebhookFile = { name: string; data: Uint8Array; contentType?: string };

/**
 * Sendet eine Webhook-Nachricht. Mit `files` als multipart/form-data (payload_json + files[n]);
 * Embeds können Dateien dann über `attachment://<name>` referenzieren.
 */
export async function sendWebhook(url: string, body: unknown, files: WebhookFile[] = [], opts: { withComponents?: boolean } = {}): Promise<SendResult> {
  try {
    let init: RequestInit;
    if (files.length) {
      const form = new FormData();
      form.append("payload_json", JSON.stringify(body));
      files.forEach((file, i) => form.append(`files[${i}]`, new Blob([new Uint8Array(file.data)], { type: file.contentType ?? "image/png" }), file.name));
      init = { method: "POST", body: form, signal: AbortSignal.timeout(60_000) };
    } else {
      init = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) };
    }
    const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}wait=true${opts.withComponents ? "&with_components=true" : ""}`, init);
    if (res.ok) {
      const remaining = Number(res.headers.get("x-ratelimit-remaining"));
      const resetAfter = Number(res.headers.get("x-ratelimit-reset-after"));
      if (remaining === 0 && resetAfter > 0) await new Promise((r) => setTimeout(r, resetAfter * 1000));
      return { ok: true };
    }
    if (res.status === 429) {
      const data = (await res.json().catch(() => ({}))) as { retry_after?: number };
      return { ok: false, retryAfterMs: Math.ceil((data.retry_after ?? 5) * 1000), error: "Rate limit (429)" };
    }
    const text = await res.text().catch(() => "");
    // 4xx außer 429 = dauerhafter Fehler (z. B. Webhook gelöscht / ungültig)
    return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 200)}`, permanent: res.status >= 400 && res.status < 500 };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function backoffMs(attempt: number) {
  return Math.min(30_000 * 2 ** (attempt - 1), 60 * 60_000);
}

export async function processWebhookQueue(limit = 10): Promise<{ sent: number; failed: number; skipped: number }> {
  const url = process.env.DISCORD_WEBHOOK_URL?.trim();
  const now = new Date();
  const stats = { sent: 0, failed: 0, skipped: 0 };

  const candidates = await db.webhookQueue.findMany({
    where: {
      status: { in: ["PENDING", "FAILED", "PROCESSING"] },
      nextAttemptAt: { lte: now },
      OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    include: { systemEvent: true },
  });

  for (const item of candidates) {
    // atomar beanspruchen
    const claimed = await db.webhookQueue.updateMany({
      where: { id: item.id, updatedAt: item.updatedAt },
      data: { status: "PROCESSING", lockedUntil: new Date(Date.now() + LOCK_MS) },
    });
    if (claimed.count === 0) continue;

    if (!url) {
      await db.webhookQueue.update({
        where: { id: item.id },
        data: { status: "SKIPPED", lockedUntil: null, lastError: tt("DISCORD_WEBHOOK_URL ist nicht konfiguriert") },
      });
      stats.skipped++;
      continue;
    }

    const result = await sendWebhook(url, {
      username: "QwickDesk Reports",
      embeds: [buildReportEmbed(item.systemEvent)],
      allowed_mentions: { parse: [] },
    });

    if (result.ok) {
      await db.webhookQueue.update({
        where: { id: item.id },
        data: { status: "SENT", sentAt: new Date(), lockedUntil: null, lastError: null, attempts: { increment: 1 } },
      });
      stats.sent++;
    } else if (result.retryAfterMs) {
      await db.webhookQueue.update({
        where: { id: item.id },
        data: { status: "PENDING", lockedUntil: null, lastError: result.error, nextAttemptAt: new Date(Date.now() + result.retryAfterMs) },
      });
      break; // Rate-Limit: Rest dieses Durchlaufs später
    } else {
      const attempts = item.attempts + 1;
      const dead = result.permanent || attempts >= MAX_ATTEMPTS;
      await db.webhookQueue.update({
        where: { id: item.id },
        data: {
          status: dead ? "DEAD" : "FAILED",
          attempts,
          lockedUntil: null,
          lastError: result.error,
          nextAttemptAt: new Date(Date.now() + backoffMs(attempts)),
        },
      });
      stats.failed++;
    }
  }
  return stats;
}

/** Manuelles erneutes Einreihen fehlgeschlagener Reports (Einstellungen → Webhooks). */
export async function retryDeadReports() {
  const res = await db.webhookQueue.updateMany({
    where: { status: { in: ["DEAD", "FAILED", "SKIPPED"] } },
    data: { status: "PENDING", attempts: 0, nextAttemptAt: new Date(), lockedUntil: null },
  });
  return res.count;
}
