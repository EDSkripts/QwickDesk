import { nowMs } from "@/lib/time";
import { t } from "@/lib/i18n";
import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { REPORT_CATEGORIES, getSetting } from "@/lib/server/settings";
import { PageHeader } from "@/components/common/page";
import { fmtDateTime } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { SettingsTabs } from "./settings-client";

export const metadata: Metadata = { get title() { return t("Einstellungen"); } };

export default async function SettingsPage({ searchParams }: PageArgs) {
  await requirePermission("settings.manage");
  const tab = sp(await searchParams, "tab") ?? "general";
  const [general, security, privacy, reports, queueCounts, recent, worker, version] = await Promise.all([
    getSetting("general"), getSetting("security"), getSetting("privacy"), getSetting("reports"),
    db.webhookQueue.groupBy({ by: ["status"], _count: true }),
    db.webhookQueue.findMany({ orderBy: { createdAt: "desc" }, take: 25, include: { systemEvent: { select: { summary: true, category: true, severity: true } } } }),
    db.setting.findUnique({ where: { key: "worker" } }),
    import("../../../../package.json").then((p) => p.version as string).catch(() => "?"),
  ]);
  const workerBeat = (worker?.value as { heartbeat?: string } | null)?.heartbeat;

  return (
    <>
      <PageHeader kicker="System" title={t("Einstellungen")} description={t("Allgemeine Konfiguration, Sicherheit, Datenschutz und automatische Discord-Reports.")} />
      <SettingsTabs
        tab={tab}
        general={general}
        security={security}
        privacy={privacy}
        reports={{
          categories: Object.entries(REPORT_CATEGORIES).map(([key, label]) => ({ key, label, enabled: reports[key as keyof typeof reports] })),
          webhookConfigured: !!process.env.DISCORD_WEBHOOK_URL,
          counts: Object.fromEntries(queueCounts.map((c) => [c.status, c._count])),
          recent: recent.map((r) => ({ id: r.id, status: r.status, attempts: r.attempts, lastError: r.lastError, createdAt: fmtDateTime(r.createdAt), sentAt: r.sentAt ? fmtDateTime(r.sentAt) : null, summary: r.systemEvent.summary, category: r.systemEvent.category })),
        }}
        system={{
          version, node: process.version, env: process.env.NODE_ENV ?? "development",
          workerHeartbeat: workerBeat ? fmtDateTime(new Date(workerBeat)) : null,
          workerOnline: !!workerBeat && nowMs() - new Date(workerBeat).getTime() < 120_000,
          smtp: !!process.env.SMTP_HOST, oauth: process.env.DISCORD_OAUTH_ENABLED === "true",
          appUrl: process.env.APP_URL ?? "—",
        }}
      />
    </>
  );
}
