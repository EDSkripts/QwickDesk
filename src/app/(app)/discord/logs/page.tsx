import { trs } from "@/lib/i18n/stored";
import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { Inbox } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, PageHeader, Panel, StatusPill } from "@/components/common/page";
import { FilterBar, Pagination } from "@/components/common/filter-bar";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { LABELS, fmtDateTime } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";

export const metadata: Metadata = { get title() { return t("Discord-Protokoll"); } };
const PAGE_SIZE = 40;
const QUEUE_LABEL: Record<string, string> = { get PENDING() { return t("Wartend"); }, get PROCESSING() { return t("In Arbeit"); }, get SENT() { return t("Erledigt"); }, get FAILED() { return t("Fehlgeschlagen"); }, get DEAD() { return t("Aufgegeben"); }, get SKIPPED() { return t("Übersprungen"); } };

export default async function DiscordLogsPage({ searchParams }: PageArgs) {
  await requirePermission("discord.view");
  const params = await searchParams;
  const status = sp(params, "status");
  const page = Math.max(1, Number(sp(params, "page") ?? 1) || 1);
  const q = sp(params, "q");
  const where: Prisma.DiscordOutboxWhereInput = { ...(status ? { status: status as never } : {}), ...(q ? { type: { contains: q } } : {}) };
  const [jobs, total, events] = await Promise.all([
    db.discordOutbox.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.discordOutbox.count({ where }),
    db.systemEvent.findMany({ where: { source: "DISCORD" }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  return (
    <>
      <LiveRefresh intervalMs={20_000} />
      <PageHeader kicker="Integration" title={t("Discord-Protokoll")} description={t("Aufträge an den Bot (Web → Discord) und Ereignisse aus Discord.")} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div>
          <FilterBar searchPlaceholder={t("Auftragstyp, z. B. ticket.message")} filters={[{ key: "status", label: t("Alle Status"), options: Object.entries(QUEUE_LABEL).map(([value, label]) => ({ value, label })) }]} />
          <div className="nx-card overflow-hidden">
            {jobs.length === 0 ? <EmptyState icon={Inbox} title={t("Keine Aufträge")} /> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="px-5 py-3 font-medium">{t("Auftrag")}</th><th className="px-3 py-3 font-medium">Status</th><th className="px-3 py-3 font-medium">{t("Versuche")}</th><th className="px-5 py-3 text-right font-medium">{t("Erstellt / erledigt")}</th></tr></thead>
                  <tbody>
                    {jobs.map((j) => (
                      <tr key={j.id} className="border-b border-border/60 last:border-0">
                        <td className="max-w-[320px] px-5 py-2.5"><div className="font-mono text-xs">{j.type}</div>{j.lastError && <div className="truncate text-xs text-destructive" title={j.lastError}>{j.lastError}</div>}</td>
                        <td className="px-3 py-2.5"><StatusPill status={j.status} label={QUEUE_LABEL[j.status] ?? j.status} /></td>
                        <td className="nx-num px-3 py-2.5">{j.attempts}</td>
                        <td className="px-5 py-2.5 text-right text-xs text-muted-foreground">{fmtDateTime(j.createdAt)}{j.processedAt && <div>{fmtDateTime(j.processedAt)}</div>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <Pagination page={page} pageCount={Math.ceil(total / PAGE_SIZE)} />
        </div>
        <Panel title={t("Ereignisse aus Discord")}>
          <ul className="space-y-3 text-sm">
            {events.map((e) => (
              <li key={e.id}>
                <div className="flex items-center gap-2"><StatusPill status={e.severity} label={trs(e.module)} /><span className="text-xs text-muted-foreground">{fmtDateTime(e.createdAt)}</span></div>
                <div className="mt-1">{trs(e.summary)}</div>
                <div className="text-xs text-muted-foreground">{e.actorLabel} · {LABELS.source[e.source]}</div>
              </li>
            ))}
            {!events.length && <li className="text-muted-foreground">{t("Noch keine Ereignisse aus Discord.")}</li>}
          </ul>
        </Panel>
      </div>
    </>
  );
}
