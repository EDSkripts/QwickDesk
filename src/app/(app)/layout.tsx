import { Suspense } from "react";
import { requireUser } from "@/lib/auth/dal";
import { NAVIGATION } from "@/lib/navigation";
import { canAny } from "@/lib/permissions";
import { getNavBadges } from "@/lib/server/badges";
import { db } from "@/lib/server/db";
import { SidebarBrand, SidebarNav } from "@/components/shell/sidebar";
import { Header } from "@/components/shell/header";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { OfflineBanner } from "@/components/shell/offline-banner";
import { NotificationAlerts } from "@/components/shell/notification-alerts";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  const sections = NAVIGATION.map((s) => ({
    ...s,
    items: s.items.filter((i) => !i.perm || canAny(user.access, Array.isArray(i.perm) ? i.perm : [i.perm])),
  })).filter((s) => s.items.length > 0);

  const [badges, notifications] = await Promise.all([
    getNavBadges(user.id, user.access),
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);

  const headerUser = {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
    roleName: user.role.name,
    roleColor: user.role.color,
    hasAvatar: !!user.avatarPath,
  };

  return (
    <div className="flex min-h-svh bg-background">
      <aside className="sticky top-0 hidden h-svh w-[264px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <SidebarBrand />
        <div className="flex-1 overflow-y-auto pt-2">
          <Suspense>
            <SidebarNav sections={sections} badges={badges} />
          </Suspense>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          user={headerUser}
          sections={sections}
          badges={badges}
          notifications={notifications.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString() }))}
        />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
      <LiveRefresh intervalMs={30_000} realtime />
      <OfflineBanner />
      <NotificationAlerts />
    </div>
  );
}
