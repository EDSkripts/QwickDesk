import { trs } from "@/lib/i18n/stored";
import { daysAgo } from "@/lib/time";
import { t, intlLocale } from "@/lib/i18n";
import type { Metadata } from "next";
import { ScrollText } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, PageHeader, Pill } from "@/components/common/page";
import { FilterBar, Pagination } from "@/components/common/filter-bar";
import { LABELS, fmtDateTime } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";

export const metadata: Metadata = { get title() { return t("Audit-Log"); } };
const PAGE_SIZE = 50;

/** JSON-Werte kompakt darstellen (sensible Felder wurden bereits beim Schreiben entfernt). */
function short(v: unknown) {
  if (v === null || v === undefined) return null;
  const s = JSON.stringify(v);
  return s.length > 220 ? `${s.slice(0, 220)}…` : s;
}

export default async function AuditPage({ searchParams }: PageArgs) {
  await requirePermission("audit.view");
  const params = await searchParams;
  const q = sp(params, "q");
  const moduleName = sp(params, "module");
  const source = sp(params, "source");
  const days = Number(sp(params, "days") ?? 0);
  const page = Math.max(1, Number(sp(params, "page") ?? 1) || 1);

  const where: Prisma.AuditLogWhereInput = {
    ...(moduleName ? { module: moduleName } : {}),
    ...(source ? { source: source as never } : {}),
    ...(days > 0 ? { createdAt: { gte: daysAgo(days) } } : {}),
    ...(q ? { OR: [{ summary: { contains: q } }, { actorLabel: { contains: q } }, { entityId: q }] } : {}),
  };
  const [logs, total, modules] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ["module"], select: { module: true }, orderBy: { module: "asc" } }),
  ]);

  return (
    <>
      <PageHeader kicker={t("Sicherheit")} title={t("Audit-Log")} description={t("{0} Einträge – wer hat wann was geändert. Passwörter, Tokens und Antworten werden nie protokolliert.", total.toLocaleString(intlLocale()))} />
      <FilterBar
        searchPlaceholder={t("Text, Person oder Objekt-ID …")}
        filters={[
          { key: "module", label: t("Alle Module"), options: modules.map((m) => ({ value: m.module, label: trs(m.module) })) },
          { key: "source", label: t("Alle Quellen"), options: Object.entries(LABELS.source).map(([value, label]) => ({ value, label })) },
          { key: "days", label: t("Gesamter Zeitraum"), options: [{ value: "1", label: t("Letzte 24 Stunden") }, { value: "7", label: t("Letzte 7 Tage") }, { value: "30", label: t("Letzte 30 Tage") }] },
        ]}
      />
      <div className="nx-card overflow-hidden">
        {logs.length === 0 ? <EmptyState icon={ScrollText} title={t("Keine Einträge")} /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-5 py-3 font-medium">{t("Zeitpunkt")}</th>
                  <th className="px-3 py-3 font-medium">Person</th>
                  <th className="px-3 py-3 font-medium">{t("Modul")}</th>
                  <th className="px-3 py-3 font-medium">{t("Ereignis")}</th>
                  <th className="px-5 py-3 font-medium">{t("Änderung")}</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => {
                  const oldV = short(l.oldValue);
                  const newV = short(l.newValue);
                  return (
                    <tr key={l.id} className="border-b border-border/60 align-top last:border-0">
                      <td className="nx-num whitespace-nowrap px-5 py-3 text-xs text-muted-foreground">{fmtDateTime(l.createdAt)}</td>
                      <td className="px-3 py-3">
                        <div>{trs(l.actorLabel)}</div>
                        <div className="text-[11px] text-muted-foreground">{LABELS.source[l.source]}{l.ip && ` · ${l.ip}`}</div>
                      </td>
                      <td className="px-3 py-3"><Pill>{trs(l.module)}</Pill></td>
                      <td className="max-w-[320px] px-3 py-3">
                        <div>{trs(l.summary)}</div>
                        <div className="text-[11px] text-muted-foreground">{l.action}{l.entityType && ` · ${l.entityType}`}</div>
                      </td>
                      <td className="max-w-[340px] px-5 py-3 font-mono text-[11px] text-muted-foreground">
                        {oldV && <div className="break-all text-destructive/80">− {oldV}</div>}
                        {newV && <div className="break-all text-success/90">+ {newV}</div>}
                        {!oldV && !newV && "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Pagination page={page} pageCount={Math.ceil(total / PAGE_SIZE)} />
    </>
  );
}
