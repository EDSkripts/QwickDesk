import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, PageHeader } from "@/components/common/page";
import { UserAvatar } from "@/components/common/user-avatar";
import { displayName } from "@/lib/format";
import { DepartmentDialog, DepartmentDelete } from "./department-client";

export const metadata: Metadata = { get title() { return t("Abteilungen"); } };

export default async function DepartmentsPage() {
  const user = await requirePermission("team.view");
  const canManage = hasPerm(user, "departments.manage");
  const [departments, leads] = await Promise.all([
    db.department.findMany({
      orderBy: { name: "asc" },
      include: {
        leads: { orderBy: { username: "asc" }, select: { id: true, username: true, firstName: true, lastName: true, avatarPath: true } },
        members: { where: { status: { not: "LEFT" } }, include: { user: { select: { id: true, username: true, firstName: true, lastName: true, avatarPath: true } } }, take: 8 },
        _count: { select: { members: { where: { status: { not: "LEFT" } } } } },
      },
    }),
    canManage ? db.user.findMany({ where: { status: "ACTIVE", member: { isNot: null } }, orderBy: { username: "asc" }, select: { id: true, username: true, firstName: true, lastName: true } }) : [],
  ]);
  const leadOptions = leads.map((l) => ({ id: l.id, name: displayName(l) }));

  return (
    <>
      <PageHeader kicker="Team" title={t("Abteilungen")} description={t("Struktur des Teams mit Leitung und Mitgliedern.")} actions={canManage && <DepartmentDialog leads={leadOptions} />} />
      {departments.length === 0 ? (
        <div className="nx-card"><EmptyState icon={Building2} title={t("Noch keine Abteilungen")} description={t("Lege Abteilungen an, um dein Team zu strukturieren.")} /></div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {departments.map((d) => (
            <div key={d.id} className="nx-card nx-hover flex flex-col p-5">
              <div className="flex items-start gap-3">
                <span className="mt-1 size-3 rounded-full" style={{ background: d.color }} />
                <div className="min-w-0 flex-1">
                  <h2 className="font-medium">{d.name}</h2>
                  <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{d.description || t("Keine Beschreibung")}</p>
                </div>
                {canManage && (
                  <div className="flex gap-1">
                    <DepartmentDialog leads={leadOptions} value={{ id: d.id, name: d.name, description: d.description, color: d.color, leadIds: d.leads.map((l) => l.id) }} />
                    <DepartmentDelete id={d.id} name={d.name} />
                  </div>
                )}
              </div>
              <div className="mt-5 flex items-center justify-between border-t pt-4 text-sm">
                <div className="flex -space-x-2">
                  {d.members.map((m) => (
                    <Link key={m.id} href={`/team/${m.id}`} title={displayName(m.user)}>
                      <UserAvatar userId={m.user.id} name={displayName(m.user)} hasAvatar={!!m.user.avatarPath} className="size-7 ring-2 ring-card" />
                    </Link>
                  ))}
                  {d.members.length === 0 && <span className="text-xs text-muted-foreground">{t("Keine Mitglieder")}</span>}
                </div>
                <span className="text-xs text-muted-foreground">{d._count.members} {t("Mitglieder")}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted-foreground">
                {d.leads.length > 1 ? t("Leitungen:") : t("Leitung:")}
                {d.leads.length === 0 && <span className="text-foreground/90">—</span>}
                {d.leads.map((l) => (
                  <span key={l.id} className="inline-flex items-center gap-1.5 text-foreground/90">
                    <UserAvatar userId={l.id} name={displayName(l)} hasAvatar={!!l.avatarPath} className="size-5" />
                    {displayName(l)}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
