import type { Metadata } from "next";
import { Gavel } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, PageHeader, StatCard } from "@/components/common/page";
import { FilterBar, Pagination } from "@/components/common/filter-bar";
import { fmtDateTime } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { CASE_TYPES, fmtDuration } from "@/lib/bot/mod-types";
import { NewActionButton, RevokeButton } from "./client";

export const metadata: Metadata = { title: "Moderation" };
const PAGE_SIZE = 40;

export default async function ModerationPage({ searchParams }: PageArgs) {
  await requirePermission("bot.moderate");
  const params = await searchParams;
  const type = sp(params, "type");
  const q = sp(params, "q")?.trim();
  const page = Math.max(1, Number(sp(params, "page") ?? 1) || 1);
  const where: Prisma.ModCaseWhereInput = {
    ...(type ? { type } : {}),
    ...(q ? { OR: [{ targetId: q }, { targetTag: { contains: q, mode: "insensitive" } }, { moderatorTag: { contains: q, mode: "insensitive" } }, { reason: { contains: q, mode: "insensitive" } }, ...(/^\d{1,9}$/.test(q) ? [{ number: Number(q) }] : [])] } : {}),
  };
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const [cases, total, week, activeBans, activeWarns] = await Promise.all([
    db.modCase.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.modCase.count({ where }),
    db.modCase.count({ where: { createdAt: { gte: weekAgo } } }),
    db.modCase.count({ where: { type: "BAN", active: true } }),
    db.modCase.count({ where: { type: "WARN", active: true } }),
  ]);
  return (
    <>
      <PageHeader kicker="Discord" title="Moderation" description="Fallakte aller Verwarnungen, Timeouts, Kicks und Banns – aus Discord, dem Dashboard und der Auto-Moderation." actions={<NewActionButton />} />
      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="Fälle (7 Tage)" value={week} />
        <StatCard label="Aktive Verwarnungen" value={activeWarns} />
        <StatCard label="Aktive Banns" value={activeBans} />
      </div>
      <FilterBar searchPlaceholder="Nutzer, Nutzer-ID, Grund oder Fallnummer" filters={[{ key: "type", label: "Alle Arten", options: Object.entries(CASE_TYPES).map(([value, t]) => ({ value, label: t.label })) }]} />
      <div className="nx-card overflow-hidden">
        {cases.length === 0 ? <EmptyState icon={Gavel} title="Keine Fälle" description="Sobald moderiert wird, erscheinen die Fälle hier." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Fall</th><th className="px-3 py-3 font-medium">Mitglied</th><th className="px-3 py-3 font-medium">Grund</th><th className="px-3 py-3 font-medium">Moderator</th><th className="px-5 py-3 text-right font-medium">Datum</th>
              </tr></thead>
              <tbody>
                {cases.map((c) => {
                  const t = CASE_TYPES[c.type as keyof typeof CASE_TYPES];
                  return (
                    <tr key={c.id} className={`border-b border-border/60 last:border-0 ${c.active ? "" : "opacity-55"}`}>
                      <td className="px-5 py-2.5"><div className="font-medium">{t?.icon} {t?.label ?? c.type}</div><div className="nx-num text-xs text-muted-foreground">#{c.number}{c.durationMs ? ` · ${fmtDuration(c.durationMs)}` : ""}{!c.active && " · aufgehoben"}</div></td>
                      <td className="px-3 py-2.5"><div>{c.targetTag}</div><div className="font-mono text-xs text-muted-foreground">{c.targetId}</div></td>
                      <td className="max-w-[320px] px-3 py-2.5"><div className="line-clamp-2">{c.reason ?? "—"}</div></td>
                      <td className="px-3 py-2.5"><div>{c.moderatorTag}</div><div className="text-xs text-muted-foreground">{c.source === "WEB" ? "Dashboard" : c.source === "SYSTEM" ? "Automatisch" : "Discord"}</div></td>
                      <td className="px-5 py-2.5 text-right text-xs text-muted-foreground">{fmtDateTime(c.createdAt)}{c.active && ["WARN", "TIMEOUT", "BAN"].includes(c.type) && <div className="mt-1"><RevokeButton id={c.id} number={c.number} /></div>}</td>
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
