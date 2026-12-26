import type { Prisma, Severity, Source } from "@/generated/prisma/client";
import { t } from "@/lib/i18n";
import { db, type DbClient } from "./db";
import { getSetting, type ReportCategory } from "./settings";

/**
 * Zentrale Event-Logging-Architektur
 * ──────────────────────────────────
 * Jede relevante Änderung ruft `recordEvent` auf. Das schreibt – idealerweise in derselben
 * Transaktion wie die eigentliche Änderung –
 *   1. einen AuditLog-Eintrag (wer/was/wann/alt/neu/Quelle),
 *   2. ein SystemEvent (Aktivitätsfeed + Report-Grundlage) und
 *   3. einen WebhookQueue-Eintrag, sofern die Report-Kategorie aktiv ist.
 * Der Worker (`worker/index.ts`) liefert die Queue mit Retries/Backoff an DISCORD_WEBHOOK_URL aus.
 * Durch die 1:1-Beziehung SystemEvent ↔ WebhookQueue (unique) entsteht nie ein doppelter Report.
 */

export type Actor = { id?: string | null; label: string };
export const SYSTEM_ACTOR: Actor = { id: null, label: "System" };

export type ReportField = { name: string; value: string; inline?: boolean };

export type EventInput = {
  type: string;
  category: ReportCategory;
  module: string;
  actor: Actor;
  source: Source;
  summary: string;
  severity?: Severity;
  result?: string;
  /** Nur nicht-sensible Felder – werden im Discord-Report angezeigt */
  fields?: ReportField[];
  audit?: {
    action: string;
    entityType?: string;
    entityId?: string;
    targetUserId?: string | null;
    oldValue?: unknown;
    newValue?: unknown;
    ip?: string | null;
  };
  /** false = nur protokollieren, nie reporten */
  report?: boolean;
};

const SECRET_PATTERNS = [
  /discord(?:app)?\.com\/api\/webhooks\/\S+/gi,
  /[MN][A-Za-z\d]{23,}\.[\w-]{6}\.[\w-]{27,}/g, // Discord-Bot-Token
  /\$argon2[^\s]+/g,
  /(password|passwort|token|secret)\s*[:=]\s*\S+/gi,
];

/** Entfernt Tokens, Webhook-URLs und Passwörter aus beliebigem Text. */
export function scrubSensitive(text: string): string {
  return SECRET_PATTERNS.reduce((acc, re) => acc.replace(re, "[entfernt]"), text);
}

const SENSITIVE_KEYS = /pass|token|secret|hash|webhook|answer|antwort|email|ip/i;

function sanitizeJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>).map(([k, val]) =>
          /pass|token|secret|hash|webhook/i.test(k) ? [k, "[entfernt]"] : [k, walk(val)],
        ),
      );
    }
    if (v instanceof Date) return v.toISOString();
    return v;
  };
  return JSON.parse(JSON.stringify(walk(value))) as Prisma.InputJsonValue;
}

let reportCache: { at: number; value: Record<string, boolean> } | null = null;
async function reportEnabled(category: ReportCategory) {
  if (!reportCache || Date.now() - reportCache.at > 30_000) {
    reportCache = { at: Date.now(), value: await getSetting("reports") };
  }
  return reportCache.value[category] !== false;
}
export function invalidateReportCache() {
  reportCache = null;
}

export async function recordEvent(input: EventInput, client: DbClient = db) {
  const fields = (input.fields ?? [])
    .filter((f) => !SENSITIVE_KEYS.test(f.name) || f.name === "Status")
    .map((f) => ({ ...f, value: scrubSensitive(String(f.value)).slice(0, 1000) || "—" }));

  if (input.audit) {
    await client.auditLog.create({
      data: {
        actorId: input.actor.id ?? null,
        actorLabel: input.actor.label,
        source: input.source,
        module: input.module,
        action: input.audit.action,
        entityType: input.audit.entityType,
        entityId: input.audit.entityId,
        targetUserId: input.audit.targetUserId ?? null,
        summary: input.summary,
        oldValue: sanitizeJson(input.audit.oldValue),
        newValue: sanitizeJson(input.audit.newValue),
        ip: input.audit.ip ?? null,
      },
    });
  }

  const shouldReport = input.report !== false && (await reportEnabled(input.category));
  const event = await client.systemEvent.create({
    data: {
      type: input.type,
      category: input.category,
      module: input.module,
      severity: input.severity ?? "INFO",
      actorLabel: input.actor.label,
      source: input.source,
      summary: scrubSensitive(input.summary),
      fields,
      result: input.result ?? t("Erfolgreich"),
      ...(shouldReport ? { webhook: { create: {} } } : {}),
    },
  });
  return event;
}

/** Fehler zentral protokollieren und (falls aktiv) melden – wirft selbst nie. */
export async function recordError(module: string, error: unknown, context?: string) {
  try {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[${module}]`, context ?? "", error);
    await recordEvent({
      type: "error",
      category: "errors",
      module,
      actor: SYSTEM_ACTOR,
      source: "SYSTEM",
      severity: "ERROR",
      summary: context ? `${context}: ${message}` : message,
      result: t("Fehlgeschlagen"),
    });
  } catch (inner) {
    console.error("[events] Fehler konnte nicht protokolliert werden", inner);
  }
}
