import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { ClipboardList, PanelTop, Settings2 } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Pill, StatusPill } from "@/components/common/page";
import { FilterBar, Pagination } from "@/components/common/filter-bar";
import { LABELS, applicationNo, displayName, fmtDate, fmtRelative } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { get title() { return t("Bewerbungen"); } };
const PAGE_SIZE = 25;
const STATUSES = ["NEW", "IN_REVIEW", "INTERVIEW", "ON_HOLD", "ACCEPTED", "REJECTED"] as const;

export default async function ApplicationsPage({ searchParams }: PageArgs) {
  const user = await requirePermission("applications.view");
  const params = await searchParams;
  const status = sp(params, "status");
  const q = sp(params, "q");
  const positionId = sp(params, "position");
  const page = Math.max(1, Number(sp(params, "page") ?? 1) || 1);
  const qNum = q && /^(b-)?\d+$/i.test(q) ? Number(q.replace(/^b-/i, "")) : null;

  const where: Prisma.ApplicationWhereInput = {
    ...(status && (STATUSES as readonly string[]).includes(status) ? { status: status as never } : {}),
    ...(positionId ? { positionId } : {}),
    ...(q
      ? { OR: [...(qNum ? [{ number: qNum }] : []), { applicantName: { contains: q } }, { applicantDiscordTag: { contains: q } }, { applicantDiscordId: { contains: q } }] }
      : {}),
  };

  const [apps, total, positions, counts] = await Promise.all([
    db.application.findMany({ where, include: { jobPosition: true, assignee: true }, orderBy: { submittedAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.application.count({ where }),
    db.applicationPosition.findMany({ orderBy: { position: "asc" } }),
    db.application.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;

  return (
    <>
      <PageHeader
        kicker="Discord"
        title={t("Bewerbungen")}
        description={t("Bewerbungen gehen über das Discord-Panel oder /bewerbung ein und werden hier bearbeitet.")}
        actions={hasPerm(user, "applications.configure") && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" asChild><Link href="/applications/panel"><PanelTop /> {t("Discord-Panel")}</Link></Button>
            <Button variant="secondary" asChild><Link href="/applications/form"><Settings2 /> {t("Formular & Positionen")}</Link></Button>
          </div>
        )}
      />
      <div className="mb-4 flex flex-wrap gap-1.5">
        <Link href="/applications" className={cn("rounded-lg border px-3 py-1.5 text-sm transition-colors", !status ? "border-white/20 bg-white/[0.07]" : "text-muted-foreground hover:text-foreground")}>
          {t("Alle")} <span className="nx-num ml-1 text-muted-foreground">{counts.reduce((a, c) => a + c._count, 0)}</span>
        </Link>
        {STATUSES.map((s) => (
          <Link key={s} href={`/applications?status=${s}`} className={cn("rounded-lg border px-3 py-1.5 text-sm transition-colors", status === s ? "border-white/20 bg-white/[0.07]" : "text-muted-foreground hover:text-foreground")}>
            {LABELS.applicationStatus[s]} <span className="nx-num ml-1 text-muted-foreground">{count(s)}</span>
          </Link>
        ))}
      </div>
      <FilterBar searchPlaceholder={t("Nummer, Name, Discord …")} filters={[{ key: "position", label: t("Alle Positionen"), options: positions.map((p) => ({ value: p.id, label: p.name })) }]} />

      <div className="nx-card overflow-hidden">
        {apps.length === 0 ? (
          <EmptyState icon={ClipboardList} title={t("Keine Bewerbungen")} description={t("Sobald sich jemand über Discord bewirbt, erscheint die Bewerbung hier.")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-5 py-3 font-medium">{t("Bewerber")}</th>
                  <th className="px-3 py-3 font-medium">Position</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">{t("Bearbeiter")}</th>
                  <th className="px-5 py-3 text-right font-medium">{t("Eingegangen")}</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((a) => (
                  <tr key={a.id} className="group border-b border-border/60 transition-colors last:border-0 hover:bg-white/[0.02]">
                    <td className="px-5 py-3">
                      <Link href={`/applications/${a.number}`} className="block">
                        <span className="flex items-center gap-2">
                          <span className="nx-num text-xs text-muted-foreground">{applicationNo(a.number)}</span>
                          <span className="font-medium group-hover:text-brand">{a.applicantName}</span>
                          {a.anonymizedAt && <Pill>{t("anonymisiert")}</Pill>}
                        </span>
                        {a.applicantDiscordTag && <span className="text-xs text-muted-foreground">@{a.applicantDiscordTag}</span>}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">{a.jobPosition.name}</td>
                    <td className="px-3 py-3"><StatusPill status={a.status} label={LABELS.applicationStatus[a.status]} /></td>
                    <td className="px-3 py-3 text-muted-foreground">{a.assignee ? displayName(a.assignee) : "—"}</td>
                    <td className="px-5 py-3 text-right text-muted-foreground" title={fmtDate(a.submittedAt)}>{fmtRelative(a.submittedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Pagination page={page} pageCount={Math.ceil(total / PAGE_SIZE)} />
    </>
  );
}
