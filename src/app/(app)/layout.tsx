import { trs } from "@/lib/i18n/stored";
import { requireUser } from "@/lib/auth/dal";
import { NAVIGATION } from "@/lib/navigation";
import { canAny } from "@/lib/permissions";
import { getNavBadges } from "@/lib/server/badges";
import { isPlatformAdmin, lockedModules } from "@/lib/server/features";
import { db } from "@/lib/server/db";
import { Header } from "@/components/shell/header";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { OfflineBanner } from "@/components/shell/offline-banner";
import { NotificationAlerts } from "@/components/shell/notification-alerts";
import { parseTheme, themeVars } from "@/lib/theme";
import { ServerBar } from "@/components/shell/server-bar";
import { guildIconUrl } from "@/lib/discord-guilds";
import { loadMaintenances } from "@/lib/server/maintenance";
import { bannerMaintenance } from "@/lib/status/maintenance";
import { MaintenanceNotice } from "@/components/status/maintenance-notice";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  const [platform, locked] = await Promise.all([isPlatformAdmin(user.id), lockedModules(user.tenant?.guildId)]);
  // Team-Panel: QwickDesk-Team ohne gewählten Server – Support, Community und Bewerbungen braucht es dort nicht
  const teamPanel = platform && !user.tenant;
  const sections = NAVIGATION.filter((s) => !(teamPanel && s.teamHidden)).map((s) => ({
    ...s,
    items: s.items
      .filter((i) => !(teamPanel && i.teamHidden))
      .filter((i) => (i.platform ? platform : !i.perm || canAny(user.access, Array.isArray(i.perm) ? i.perm : [i.perm])))
      .map((i) => (i.module && (locked as string[]).includes(i.module) ? { ...i, wip: true } : i)),
  })).filter((s) => s.items.length > 0);

  const [badges, notifications, maintenance] = await Promise.all([
    getNavBadges(user.id, user.access),
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 }),
    loadMaintenances().then((l) => bannerMaintenance(l)).catch(() => null),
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
          notifications={notifications.map((n) => ({ id: n.id, title: trs(n.title), body: trs(n.body), link: n.link, readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString() }))}
        />
        {maintenance && <MaintenanceNotice m={maintenance} />}
        {user.tenant && <ServerBar tenant={{ guildId: user.tenant.guildId, name: user.tenant.name, icon: guildIconUrl(user.tenant.guildId, user.tenant.iconHash, 64) }} />}
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-7 sm:px-6 lg:px-8 lg:py-10">{children}</main>
      </div>
      <LiveRefresh intervalMs={30_000} realtime />
      <OfflineBanner />
      <NotificationAlerts />
    </div>
  );
}
