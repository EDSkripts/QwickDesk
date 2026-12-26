import { trs } from "@/lib/i18n/stored";
import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { Bell } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, PageHeader } from "@/components/common/page";
import { fmtDateTime, fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { NotificationToolbar, NotificationOpen } from "./notification-client";
import { DeviceNotificationSettings } from "./device-settings";

export const metadata: Metadata = { get title() { return t("Benachrichtigungen"); } };

export default async function NotificationsPage() {
  const user = await requireUser();
  const items = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 200 });
  const unread = items.filter((n) => !n.readAt).length;
  return (
    <>
      <PageHeader kicker={t("Persönlich")} title={t("Benachrichtigungen")} description={unread ? `${unread} ungelesen` : t("Alles gelesen")} actions={<NotificationToolbar hasUnread={unread > 0} hasRead={items.length > unread} />} />
      <DeviceNotificationSettings />
      <div className="nx-card overflow-hidden">
        {items.length === 0 ? <EmptyState icon={Bell} title={t("Keine Benachrichtigungen")} description={t("Hier erscheinen Zuweisungen, neue Tickets, Bewerbungen, Termine und Nachrichten.")} /> : (
          <ul className="divide-y">
            {items.map((n) => {
              const body = (
                <div className="flex gap-3 px-5 py-3.5">
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand")} />
                  <div className="min-w-0 flex-1">
                    <div className={cn("text-sm", !n.readAt && "font-medium")}>{trs(n.title)}</div>
                    {n.body && <div className="truncate text-xs text-muted-foreground">{trs(n.body)}</div>}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground" title={fmtDateTime(n.createdAt)}>{fmtRelative(n.createdAt)}</span>
                </div>
              );
              return (
                <li key={n.id} className="transition-colors hover:bg-white/[0.02]">
                  {n.link ? <NotificationOpen id={n.id} unread={!n.readAt}><Link href={n.link}>{body}</Link></NotificationOpen> : <NotificationOpen id={n.id} unread={!n.readAt}>{body}</NotificationOpen>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
