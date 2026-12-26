"use client";

import { CheckCheck, Trash2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/common/use-action";
import { deleteReadNotifications, markAllNotificationsRead, markNotificationRead } from "./actions";

export function NotificationToolbar({ hasUnread, hasRead }: { hasUnread: boolean; hasRead: boolean }) {
  const { run, pending } = useAction();
  return (
    <div className="flex gap-2">
      <Button variant="secondary" disabled={!hasUnread || pending} onClick={() => run(() => markAllNotificationsRead({}), { success: t("Alle als gelesen markiert.") })}><CheckCheck /> {t("Alle gelesen")}</Button>
      <Button variant="ghost" disabled={!hasRead || pending} onClick={() => run(() => deleteReadNotifications({}), { success: t("Gelesene entfernt.") })}><Trash2 /> {t("Gelesene löschen")}</Button>
    </div>
  );
}

/** Markiert eine Benachrichtigung beim Anklicken als gelesen. */
export function NotificationOpen({ id, unread, children }: { id: string; unread: boolean; children: React.ReactNode }) {
  const { run } = useAction();
  return <div onClickCapture={() => unread && run(() => markNotificationRead({ id }))}>{children}</div>;
}
