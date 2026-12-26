import { trs } from "@/lib/i18n/stored";
import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Award, History, Plane } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, Field, Panel, Pill, StatCard, StatusPill } from "@/components/common/page";
import { UserAvatar } from "@/components/common/user-avatar";
import { LABELS, displayName, fmtDate, fmtDateTime, fmtRelative } from "@/lib/format";
import type { PageArgs } from "@/lib/types";
import { MemberActions, RecordForm, RecordDelete } from "./member-client";

export const metadata: Metadata = { get title() { return t("Profil"); } };

const RECORD_TONES: Record<string, "success" | "danger" | "warning" | "brand" | "violet" | "neutral"> = {
  PROMOTION: "success", DEMOTION: "warning", WARNING: "danger", FEEDBACK: "brand", REVIEW: "violet", TRAINING: "brand", TALK: "violet", NOTE: "neutral",
};

export default async function MemberPage({ params }: PageArgs<{ id: string }>) {
  const user = await requirePermission("team.view");
  const { id } = await params;
  const member = await db.teamMember.findUnique({
    where: { id },
    include: {
      user: { include: { role: true, sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } }, select: { id: true } } } },
      department: true,
      records: { orderBy: { occurredAt: "desc" }, include: { author: { select: { username: true, firstName: true, lastName: true } } } },
    },
  });
  if (!member) notFound();

  const canInternal = hasPerm(user, "team.internal") || member.userId === user.id;
  const canRecords = hasPerm(user, "team.records");
  const canManage = hasPerm(user, "team.manage");
  const name = displayName(member.user);

  const [activity, absences, ticketsHandled, tasksDone, roles, departments] = await Promise.all([
    db.auditLog.findMany({
      where: { OR: [{ targetUserId: member.userId }, { actorId: member.userId }], action: { notIn: ["login", "logout"] } },
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    db.absence.findMany({ where: { userId: member.userId }, orderBy: { startDate: "desc" }, take: 5 }),
    db.ticket.count({ where: { closedById: member.userId } }),
    db.task.count({ where: { assigneeId: member.userId, status: "DONE" } }),
    db.role.findMany({ orderBy: { position: "desc" } }),
    db.department.findMany({ orderBy: { name: "asc" } }),
  ]);
  const assignableRoles = roles.filter((r) => user.role.position >= 1000 || r.position < user.role.position || r.id === member.user.roleId);
  const visibleRecords = member.records.filter((r) => canRecords || canInternal || r.type !== "NOTE");

  return (
    <>
      <Link href="/team" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {t("Teammitglieder")}
      </Link>

      <div className="nx-card mb-4 flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
        <UserAvatar userId={member.userId} name={name} hasAvatar={!!member.user.avatarPath} className="size-16 text-lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-[-0.03em]">{name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>@{member.user.username}</span>
            <Pill className="gap-2"><span className="size-2 rounded-full" style={{ background: member.user.role.color }} />{member.user.role.name}</Pill>
            <StatusPill status={member.status} label={LABELS.memberStatus[member.status]} />
            {member.department && <Pill tone="neutral">{member.department.name}</Pill>}
            {!member.user.loginEnabled && <Pill tone="warning">{t("Kein Web-Login")}</Pill>}
          </div>
        </div>
        {(canManage || hasPerm(user, "users.manage")) && member.userId !== user.id && (
          <MemberActions
            memberId={member.id}
            status={member.status}
            canManage={canManage}
            canUsers={hasPerm(user, "users.manage")}
            roles={assignableRoles.map((r) => ({ id: r.id, name: r.name }))}
            departments={departments}
            values={{
              memberId: member.id, username: member.user.username, email: member.user.email, firstName: member.user.firstName, lastName: member.user.lastName,
              discordId: member.user.discordId, roleId: member.user.roleId, departmentId: member.departmentId, status: member.status,
              joinedAt: member.joinedAt.toISOString().slice(0, 10), responsibilities: member.responsibilities, notes: member.notes,
              internalInfo: canInternal ? member.internalInfo : null, loginEnabled: member.user.loginEnabled,
            }}
          />
        )}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label={t("Dabei seit")} value={<span className="text-xl">{fmtDate(member.joinedAt)}</span>} />
        <StatCard label={t("Tickets geschlossen")} value={ticketsHandled} />
        <StatCard label={t("Aufgaben erledigt")} value={tasksDone} />
        <StatCard label={t("Letzte Aktivität")} value={<span className="text-xl">{member.user.lastActiveAt ? fmtRelative(member.user.lastActiveAt) : "—"}</span>} hint={t("{0} aktive Session(s)", member.user.sessions.length)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Panel title={t("Profil")}>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="E-Mail">{hasPerm(user, "team.manage") || member.userId === user.id ? member.user.email : "verborgen"}</Field>
              <Field label="Discord">{member.user.discordId ? <span className="font-mono text-xs">{member.user.discordId}</span> : "—"}</Field>
              <Field label={t("Vor- und Nachname")}>{[member.user.firstName, member.user.lastName].filter(Boolean).join(" ") || "—"}</Field>
              <Field label={t("Letzter Login")}>{fmtDateTime(member.user.lastLoginAt)}</Field>
              <Field label={t("Zuständigkeiten")} className="sm:col-span-2"><p className="whitespace-pre-wrap text-sm">{member.responsibilities || "—"}</p></Field>
              <Field label={t("Notizen")} className="sm:col-span-2"><p className="whitespace-pre-wrap text-sm">{member.notes || "—"}</p></Field>
              {canInternal && (
                <Field label={t("Interne Informationen")} className="sm:col-span-2">
                  <p className="whitespace-pre-wrap rounded-lg border border-warning/20 bg-warning/5 p-3 text-sm">{member.internalInfo || "—"}</p>
                </Field>
              )}
            </div>
          </Panel>

          <Panel
            title={t("Entwicklung & Historie")}
            description={t("Beförderungen, Verwarnungen, Feedback, Bewertungen, Schulungen und Gespräche")}
            actions={canRecords && <RecordForm memberId={member.id} />}
            bodyClassName="pt-3"
          >
            {visibleRecords.length === 0 ? (
              <EmptyState icon={Award} title={t("Noch keine Einträge")} />
            ) : (
              <ol className="space-y-3">
                {visibleRecords.map((r) => (
                  <li key={r.id} className="rounded-xl border bg-white/[0.015] p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={RECORD_TONES[r.type]}>{LABELS.recordType[r.type]}</Pill>
                      <span className="font-medium">{r.title}</span>
                      {r.rating && <span className="text-xs text-warning">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>}
                      <span className="ml-auto text-xs text-muted-foreground">{fmtDate(r.occurredAt)}</span>
                      {canRecords && <RecordDelete id={r.id} />}
                    </div>
                    {r.content && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{r.content}</p>}
                    <p className="mt-2 text-[11px] text-muted-foreground/70">{t("von")} {r.author ? displayName(r.author) : "System"}</p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title={t("Abwesenheiten")} bodyClassName="pt-3">
            {absences.length === 0 ? (
              <EmptyState icon={Plane} title={t("Keine Abwesenheiten")} />
            ) : (
              <ul className="space-y-2">
                {absences.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{LABELS.absenceType[a.type]} · {fmtDate(a.startDate)} – {fmtDate(a.endDate)}</span>
                    <StatusPill status={a.status} label={LABELS.absenceStatus[a.status]} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title={t("Aktivitätsverlauf")} bodyClassName="pt-3">
            {activity.length === 0 ? (
              <EmptyState icon={History} title={t("Keine Aktivität")} />
            ) : (
              <ol className="space-y-3">
                {activity.map((a) => (
                  <li key={a.id} className="text-sm">
                    <p className="leading-snug">{trs(a.summary)}</p>
                    <p className="text-[11px] text-muted-foreground">{a.actorLabel} · {fmtRelative(a.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
