import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { Users } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, PageHeader, Pill, StatusPill } from "@/components/common/page";
import { FilterBar } from "@/components/common/filter-bar";
import { UserAvatar } from "@/components/common/user-avatar";
import { LABELS, displayName, fmtDate, fmtRelative } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { CreateMemberButton } from "./member-form";

export const metadata: Metadata = { get title() { return t("Teammitglieder"); } };

export default async function TeamPage({ searchParams }: PageArgs) {
  const user = await requirePermission("team.view");
  const params = await searchParams;
  const q = sp(params, "q");
  const status = sp(params, "status");
  const roleId = sp(params, "role");
  const departmentId = sp(params, "department");

  const where: Prisma.TeamMemberWhereInput = {
    ...(status ? { status: status as never } : { status: { not: "LEFT" } }),
    ...(departmentId ? { departmentId } : {}),
    user: {
      ...(roleId ? { roleId } : {}),
      ...(q
        ? {
            OR: [
              { username: { contains: q } },
              { firstName: { contains: q } },
              { lastName: { contains: q } },
              { email: { contains: q } },
              { discordId: { contains: q } },
            ],
          }
        : {}),
    },
  };

  const [members, roles, departments] = await Promise.all([
    db.teamMember.findMany({
      where,
      include: { user: { include: { role: true } }, department: true },
      orderBy: [{ user: { role: { position: "desc" } } }, { user: { username: "asc" } }],
    }),
    db.role.findMany({ orderBy: { position: "desc" } }),
    db.department.findMany({ orderBy: { name: "asc" } }),
  ]);

  const assignableRoles = roles.filter((r) => user.role.position >= 1000 || r.position < user.role.position);

  return (
    <>
      <PageHeader
        kicker="Team"
        title={t("Teammitglieder")}
        description={`${members.length} ${members.length === 1 ? t("Mitglied") : t("Mitglieder")} gefunden`}
        actions={hasPerm(user, "team.manage") && <CreateMemberButton roles={assignableRoles.map((r) => ({ id: r.id, name: r.name }))} departments={departments} />}
      />
      <FilterBar
        searchPlaceholder={t("Name, E-Mail oder Discord-ID …")}
        filters={[
          { key: "role", label: t("Alle Rollen"), options: roles.map((r) => ({ value: r.id, label: r.name })) },
          { key: "department", label: t("Alle Abteilungen"), options: departments.map((d) => ({ value: d.id, label: d.name })) },
          { key: "status", label: t("Aktive Mitglieder"), options: Object.entries(LABELS.memberStatus).map(([value, label]) => ({ value, label })) },
        ]}
      />

      <div className="nx-card overflow-hidden">
        {members.length === 0 ? (
          <EmptyState icon={Users} title={t("Keine Mitglieder gefunden")} description={t("Passe die Filter an oder lege ein neues Mitglied an.")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-5 py-3 font-medium">{t("Mitglied")}</th>
                  <th className="px-3 py-3 font-medium">{t("Rolle")}</th>
                  <th className="px-3 py-3 font-medium">{t("Abteilung")}</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">{t("Dabei seit")}</th>
                  <th className="px-5 py-3 text-right font-medium">{t("Letzte Aktivität")}</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className="group border-b border-border/60 transition-colors last:border-0 hover:bg-white/[0.02]">
                    <td className="px-5 py-3">
                      <Link href={`/team/${m.id}`} className="flex items-center gap-3">
                        <UserAvatar userId={m.userId} name={displayName(m.user)} hasAvatar={!!m.user.avatarPath} className="size-9" />
                        <span className="min-w-0">
                          <span className="block truncate font-medium group-hover:text-brand">{displayName(m.user)}</span>
                          <span className="block truncate text-xs text-muted-foreground">@{m.user.username}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-2">
                        <span className="size-2 rounded-full" style={{ background: m.user.role.color }} />
                        {m.user.role.name}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">{m.department?.name ?? "—"}</td>
                    <td className="px-3 py-3"><StatusPill status={m.status} label={LABELS.memberStatus[m.status]} /></td>
                    <td className="px-3 py-3 text-muted-foreground">{fmtDate(m.joinedAt)}</td>
                    <td className="px-5 py-3 text-right text-muted-foreground">
                      {m.user.lastActiveAt ? fmtRelative(m.user.lastActiveAt) : <Pill>{t("nie")}</Pill>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
