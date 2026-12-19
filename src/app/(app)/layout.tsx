import { requireUser } from "@/lib/auth/dal";
import { NAVIGATION } from "@/lib/navigation";
import { canAny } from "@/lib/permissions";
import { getNavBadges } from "@/lib/server/badges";
import { isPlatformAdmin } from "@/lib/server/features";
import { db } from "@/lib/server/db";
import { Header } from "@/components/shell/header";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { OfflineBanner } from "@/components/shell/offline-banner";
import { NotificationAlerts } from "@/components/shell/notification-alerts";
import { parseTheme, themeVars } from "@/lib/theme";
import { ServerBar } from "@/components/shell/server-bar";
import { guildIconUrl } from "@/lib/discord-guilds";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  const platform = await isPlatformAdmin(user.id);
  const sections = NAVIGATION.map((s) => ({
    ...s,
    items: s.items.filter((i) => (i.platform ? platform : !i.perm || canAny(user.access, Array.isArray(i.perm) ? i.perm : [i.perm]))),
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

  // Persönlicher Farbverlauf: als :root-Variablen, damit auch Dialoge und Menüs (Portale) ihn erben
  const vars = themeVars(parseTheme(user.theme));
  const themeCss = `:root{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";")}}`;

  return (
    <div className="flex min-h-svh">
      <style id="mv-theme" dangerouslySetInnerHTML={{ __html: themeCss }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          user={headerUser}
          sections={sections}
          badges={badges}
          notifications={notifications.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString() }))}
        />
        {user.tenant && <ServerBar tenant={{ guildId: user.tenant.guildId, name: user.tenant.name, icon: guildIconUrl(user.tenant.guildId, user.tenant.iconHash, 64) }} />}
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-7 sm:px-6 lg:px-8 lg:py-10">{children}</main>
      </div>
      <LiveRefresh intervalMs={30_000} realtime />
      <OfflineBanner />
      <NotificationAlerts />
    </div>
  );
}
