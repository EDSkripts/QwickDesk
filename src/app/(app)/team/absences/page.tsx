import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { addDays, differenceInCalendarDays, startOfDay } from "date-fns";
import { Plane } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, PageHeader, Panel, Pill, StatCard, StatusPill } from "@/components/common/page";
import { UserAvatar } from "@/components/common/user-avatar";
import { LABELS, displayName, fmtDate, fmtRelative } from "@/lib/format";
import { AbsenceRequestButton, AbsenceReview, AbsenceCancel } from "./absence-client";

export const metadata: Metadata = { get title() { return t("Abwesenheiten"); } };

const userSel = { id: true, username: true, firstName: true, lastName: true, avatarPath: true } as const;

export default async function AbsencesPage() {
  const user = await requirePermission(["absences.request", "absences.view"]);
  const canViewAll = hasPerm(user, "absences.view") || hasPerm(user, "absences.manage");
  const canManage = hasPerm(user, "absences.manage");
  const today = startOfDay(new Date());
  const scope = canViewAll ? {} : { userId: user.id };

  const [pending, current, upcoming, history, members] = await Promise.all([
    db.absence.findMany({ where: { ...scope, status: "PENDING" }, include: { user: { select: userSel } }, orderBy: { startDate: "asc" } }),
    db.absence.findMany({ where: { ...scope, status: "APPROVED", startDate: { lt: addDays(today, 1) }, endDate: { gte: today } }, include: { user: { select: userSel } }, orderBy: { endDate: "asc" } }),
    db.absence.findMany({ where: { ...scope, status: "APPROVED", startDate: { gte: addDays(today, 1) } }, include: { user: { select: userSel } }, orderBy: { startDate: "asc" }, take: 20 }),
    db.absence.findMany({
      where: { ...scope, OR: [{ endDate: { lt: today } }, { status: { in: ["REJECTED", "CANCELLED"] } }] },
      include: { user: { select: userSel }, reviewer: { select: userSel } },
      orderBy: { startDate: "desc" },
      take: 25,
    }),
    canManage ? db.user.findMany({ where: { status: "ACTIVE", member: { isNot: null } }, select: { id: true, username: true, firstName: true, lastName: true }, orderBy: { username: "asc" } }) : [],
  ]);

  const Row = ({ a, actions }: { a: (typeof pending)[number]; actions?: React.ReactNode }) => (
    <li className="flex flex-wrap items-center gap-3 px-5 py-3">
      <UserAvatar userId={a.user.id} name={displayName(a.user)} hasAvatar={!!a.user.avatarPath} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{displayName(a.user)}</div>
        <div className="text-xs text-muted-foreground">
          {fmtDate(a.startDate)} – {fmtDate(a.endDate)} · {differenceInCalendarDays(a.endDate, a.startDate) + 1} {t("Tag(e)")}{a.reason ? ` · ${a.reason}` : ""}
        </div>
      </div>
      <Pill tone={a.type === "SICK" ? "danger" : a.type === "VACATION" ? "brand" : "neutral"}>{LABELS.absenceType[a.type]}</Pill>
      {actions}
    </li>
  );

  return (
    <>
      <PageHeader
        kicker="Team"
        title={t("Abwesenheiten")}
        description={t("Urlaub beantragen, Krankheit melden und Abwesenheiten im Blick behalten. Genehmigte Abwesenheiten erscheinen im Kalender.")}
        actions={<AbsenceRequestButton members={members.map((m) => ({ id: m.id, name: displayName(m) }))} selfId={user.id} />}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label={t("Offene Anträge")} value={pending.length} tone={pending.length ? "warning" : "default"} />
        <StatCard label={t("Aktuell abwesend")} value={current.length} />
        <StatCard label={t("Geplant")} value={upcoming.length} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title={t("Offene Anträge")} bodyClassName="p-0 pb-2">
          {pending.length === 0 ? <EmptyState icon={Plane} title={t("Keine offenen Anträge")} /> : (
            <ul className="divide-y divide-border/60">
              {pending.map((a) => (
                <Row key={a.id} a={a} actions={
                  <div className="flex gap-1.5">
                    {canManage && a.user.id !== user.id && <AbsenceReview id={a.id} />}
                    {(a.user.id === user.id || canManage) && <AbsenceCancel id={a.id} />}
                  </div>
                } />
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={t("Aktuell abwesend")} bodyClassName="p-0 pb-2">
          {current.length === 0 ? <EmptyState icon={Plane} title={t("Niemand abwesend")} /> : (
            <ul className="divide-y divide-border/60">
              {current.map((a) => <Row key={a.id} a={a} actions={<span className="text-xs text-muted-foreground">{t("zurück")} {fmtRelative(addDays(a.endDate, 1))}</span>} />)}
            </ul>
          )}
        </Panel>
        <Panel title={t("Geplant")} bodyClassName="p-0 pb-2">
          {upcoming.length === 0 ? <EmptyState icon={Plane} title={t("Nichts geplant")} /> : (
            <ul className="divide-y divide-border/60">
              {upcoming.map((a) => <Row key={a.id} a={a} actions={(a.user.id === user.id || canManage) && <AbsenceCancel id={a.id} />} />)}
            </ul>
          )}
        </Panel>
        <Panel title={t("Verlauf")} bodyClassName="p-0 pb-2">
          {history.length === 0 ? <EmptyState icon={Plane} title={t("Kein Verlauf")} /> : (
            <ul className="divide-y divide-border/60">
              {history.map((a) => <Row key={a.id} a={a} actions={<StatusPill status={a.status} label={LABELS.absenceStatus[a.status]} />} />)}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
