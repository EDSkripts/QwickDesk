import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, Download, FileText, Paperclip } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { Field, Panel, Pill, StatusPill } from "@/components/common/page";
import { LABELS, applicationNo, displayName, fmtDateTime, fmtRelative } from "@/lib/format";
import type { PageArgs } from "@/lib/types";
import { ApplicationNotes, ApplicationSidebar } from "./application-client";

export async function generateMetadata({ params }: PageArgs<{ number: string }>): Promise<Metadata> {
  const { number } = await params;
  return { title: t("Bewerbung B-{0}", number.padStart(4, "0")) };
}

export default async function ApplicationDetailPage({ params }: PageArgs<{ number: string }>) {
  const user = await requirePermission("applications.view");
  const { number } = await params;
  const n = Number(number);
  if (!Number.isInteger(n) || n < 1) notFound();
  const app = await db.application.findUnique({
    where: { number: n },
    include: {
      jobPosition: true, assignee: true, decidedBy: true,
      answers: { orderBy: { sortOrder: "asc" } },
      attachments: { orderBy: { createdAt: "asc" } },
      reviews: { orderBy: { createdAt: "desc" }, include: { author: true } },
      events: { orderBy: { startAt: "asc" } },
    },
  });
  if (!app) notFound();
  const staff = await db.user.findMany({
    where: { status: "ACTIVE", role: { OR: [{ position: { gte: 1000 } }, { permissions: { some: { permissionKey: "applications.edit" } } }] } },
    orderBy: { username: "asc" },
  });

  return (
    <>
      <div className="mb-6">
        <Link href="/applications" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> {t("Alle Bewerbungen")}</Link>
        <div className="flex flex-wrap items-center gap-3">
          <span className="nx-num text-sm text-muted-foreground">{applicationNo(app.number)}</span>
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{app.applicantName}</h1>
          <StatusPill status={app.status} label={LABELS.applicationStatus[app.status]} />
          <Pill>{app.jobPosition.name}</Pill>
          {app.anonymizedAt && <Pill tone="warning">{t("anonymisiert")}</Pill>}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Panel title={t("Antworten")} description={t("Eingegangen {0} über {1}", fmtDateTime(app.submittedAt), LABELS.source[app.source])}>
            {app.answers.length === 0 ? (
              <p className="text-sm text-muted-foreground">{app.anonymizedAt ? t("Antworten wurden aus Datenschutzgründen gelöscht.") : t("Keine Antworten vorhanden.")}</p>
            ) : (
              <dl className="space-y-5">
                {app.answers.map((a) => (
                  <div key={a.id}>
                    <dt className="text-xs font-medium text-muted-foreground">{a.questionLabel}</dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed">{a.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Panel>

          {app.attachments.length > 0 && (
            <Panel title={t("Anhänge")} description={t("{0} {1} vom Bewerber", app.attachments.length, app.attachments.length === 1 ? t("Datei") : t("Dateien"))}>
              <ul className="space-y-4">
                {app.attachments.map((f) => {
                  const url = `/api/files/${f.id}`;
                  return (
                    <li key={f.id} className="rounded-xl border p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          {f.mimeType.startsWith("image/") || f.mimeType.startsWith("video/") ? <Paperclip className="size-4 shrink-0 text-muted-foreground" /> : <FileText className="size-4 shrink-0 text-muted-foreground" />}
                          <a href={url} target="_blank" rel="noopener" className="truncate font-medium hover:underline">{f.filename}</a>
                          <span className="shrink-0 text-xs text-muted-foreground">{fileSize(f.size)}</span>
                        </span>
                        <a href={`${url}?download`} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><Download className="size-3.5" /> {t("Herunterladen")}</a>
                      </div>
                      {f.mimeType.startsWith("image/") && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <a href={url} target="_blank" rel="noopener"><img src={url} alt={f.filename} className="mt-3 max-h-80 rounded-lg border object-contain" /></a>
                      )}
                      {f.mimeType.startsWith("video/") && <video src={url} controls preload="metadata" className="mt-3 max-h-96 w-full rounded-lg border bg-black" />}
                      {f.mimeType.startsWith("audio/") && <audio src={url} controls preload="none" className="mt-3 w-full" />}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}

          <Panel title={t("Verlauf & Notizen")}>
            <ApplicationNotes applicationId={app.id} canAdd={hasPerm(user, "applications.edit") && !app.anonymizedAt} />
            <ol className="mt-4 space-y-3">
              {app.reviews.map((r) => (
                <li key={r.id} className="rounded-lg border p-3 text-sm">
                  <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <b className="font-medium text-foreground">{r.author ? displayName(r.author) : (r.authorName ?? "System")}</b>
                    {r.type === "STATUS_CHANGE" && r.toStatus && (
                      <>{r.fromStatus && <StatusPill status={r.fromStatus} label={LABELS.applicationStatus[r.fromStatus]} />} → <StatusPill status={r.toStatus} label={LABELS.applicationStatus[r.toStatus]} /></>
                    )}
                    {r.type === "NOTE" && <Pill>{t("Notiz")}</Pill>}
                    {r.type === "ASSIGNMENT" && <Pill>{t("Zuweisung")}</Pill>}
                    <span>{fmtRelative(r.createdAt)} · {LABELS.source[r.source]}</span>
                  </div>
                  {r.content && <p className="whitespace-pre-wrap break-words">{r.content}</p>}
                </li>
              ))}
              {app.reviews.length === 0 && <li className="text-sm text-muted-foreground">{t("Noch kein Verlauf.")}</li>}
            </ol>
          </Panel>
        </div>

        <div className="space-y-5">
          <ApplicationSidebar
            app={{ id: app.id, number: app.number, status: app.status, assigneeId: app.assigneeId, anonymized: !!app.anonymizedAt, discordId: app.applicantDiscordId }}
            staff={staff.map((s) => ({ id: s.id, name: displayName(s) }))}
            perms={{ edit: hasPerm(user, "applications.edit"), decide: hasPerm(user, "applications.decide"), ticket: hasPerm(user, "applications.edit") && hasPerm(user, "tickets.edit") }}
          />
          <Panel title={t("Bewerber")}>
            <div className="grid gap-3 text-sm">
              <Field label="Name"><span>{app.applicantName}</span></Field>
              <Field label="Discord">{app.applicantDiscordTag ? <span>@{app.applicantDiscordTag}</span> : <span className="text-muted-foreground">—</span>}</Field>
              {app.applicantDiscordId && <Field label={t("Discord-ID")}><span className="nx-num">{app.applicantDiscordId}</span></Field>}
              {app.decidedAt && <Field label={t("Entscheidung")}><span>{fmtDateTime(app.decidedAt)}{app.decidedBy && ` · ${displayName(app.decidedBy)}`}</span></Field>}
              {app.decision && <Field label={t("Begründung")}><span className="whitespace-pre-wrap">{app.decision}</span></Field>}
              {app.retentionUntil && !app.anonymizedAt && <Field label={t("Automatische Anonymisierung")}><span>{fmtDateTime(app.retentionUntil)}</span></Field>}
            </div>
          </Panel>
          {app.events.length > 0 && (
            <Panel title={t("Gespräche")}>
              <ul className="space-y-2 text-sm">
                {app.events.map((e) => (
                  <li key={e.id}>
                    <Link href={`/calendar?date=${e.startAt.toISOString().slice(0, 10)}&event=${e.id}`} className="flex items-center gap-2 hover:text-brand">
                      <CalendarClock className="size-4 text-muted-foreground" /> {fmtDateTime(e.startAt)} <StatusPill status={e.status} label={LABELS.eventStatus[e.status]} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

function fileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
