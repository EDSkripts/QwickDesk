import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { Megaphone, Pin } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, PageHeader, Pill } from "@/components/common/page";
import { UserAvatar } from "@/components/common/user-avatar";
import { LABELS, displayName, fmtDateTime, fmtRelative } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AnnouncementActions, CreateAnnouncementButton, MarkRead } from "./announcement-client";

export const metadata: Metadata = { get title() { return t("Ankündigungen"); } };

export default async function AnnouncementsPage({ searchParams }: PageArgs) {
  const user = await requirePermission("announcements.view");
  const manage = hasPerm(user, "announcements.manage");
  const params = await searchParams;
  const showAll = manage && sp(params, "all") === "1";
  const now = new Date();
  const items = await db.announcement.findMany({
    where: showAll ? {} : { publishedAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    include: { author: true, reads: { where: { userId: user.id }, select: { userId: true } }, _count: { select: { reads: true } } },
    orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }],
    take: 100,
  });
  const totalTeam = manage ? await db.user.count({ where: { status: "ACTIVE" } }) : 0;
  const unread = items.filter((a) => a.reads.length === 0 && a.publishedAt <= now).map((a) => a.id);

  return (
    <>
      <MarkRead ids={unread} />
      <PageHeader
        kicker={t("Kommunikation")}
        title={t("Ankündigungen")}
        description={unread.length ? t("{0} neue Ankündigung{1}", unread.length, unread.length === 1 ? "" : "en") : t("Alles gelesen")}
        actions={manage && (
          <div className="flex gap-2">
            <a href={showAll ? "/announcements" : "/announcements?all=1"} className="inline-flex h-9 items-center rounded-lg border px-3 text-sm text-muted-foreground hover:text-foreground">
              {showAll ? t("Nur aktuelle") : t("Alle inkl. geplant/abgelaufen")}
            </a>
            <CreateAnnouncementButton />
          </div>
        )}
      />
      {items.length === 0 ? (
        <div className="nx-card"><EmptyState icon={Megaphone} title={t("Keine Ankündigungen")} description={t("Hier erscheinen interne Mitteilungen an das Team.")} /></div>
      ) : (
        <div className="space-y-4">
          {items.map((a) => {
            const isNew = unread.includes(a.id);
            const scheduled = a.publishedAt > now;
            const expired = a.expiresAt && a.expiresAt <= now;
            return (
              <article key={a.id} id={a.id} className={cn("nx-card scroll-mt-24 p-5", a.priority === "CRITICAL" && "border-destructive/40", a.priority === "IMPORTANT" && "border-warning/30")}>
                <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {a.pinned && <Pin className="size-4 text-brand" />}
                      <h2 className="text-base font-semibold">{a.title}</h2>
                      {a.priority !== "NORMAL" && <Pill tone={a.priority === "CRITICAL" ? "danger" : "warning"} dot>{LABELS.announcementPriority[a.priority]}</Pill>}
                      {isNew && <Pill tone="brand">{t("Neu")}</Pill>}
                      {scheduled && <Pill tone="violet">{t("geplant")} {fmtDateTime(a.publishedAt)}</Pill>}
                      {expired && <Pill>{t("abgelaufen")}</Pill>}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                      <UserAvatar userId={a.author?.id} name={displayName(a.author)} hasAvatar={!!a.author?.avatarPath} className="size-5 text-[9px]" />
                      {displayName(a.author)} · <span title={fmtDateTime(a.publishedAt)}>{fmtRelative(a.publishedAt)}</span>
                      {manage && <> {t("· gelesen von")} {a._count.reads}/{totalTeam}</>}
                    </div>
                  </div>
                  {manage && (
                    <AnnouncementActions a={{ id: a.id, title: a.title, content: a.content, priority: a.priority, pinned: a.pinned, notifyDiscord: a.notifyDiscord, publishedAt: a.publishedAt.toISOString(), expiresAt: a.expiresAt?.toISOString() ?? null }} />
                  )}
                </div>
                <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/90">{a.content}</div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
