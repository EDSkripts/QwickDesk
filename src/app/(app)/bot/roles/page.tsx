import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { PageHeader } from "@/components/common/page";
import { RoleMapping } from "../../discord/discord-client";

export const metadata: Metadata = { title: "Rollen-Synchronisation" };

export default async function DiscordRolesPage() {
  await requirePermission("bot.configure");
  const [{ settings, roles: discordRoles }, roles] = await Promise.all([
    loadGuildCache(),
    db.role.findMany({ orderBy: { position: "desc" }, include: { _count: { select: { users: true } } } }),
  ]);
  return (
    <>
      <PageHeader kicker="Bot-Einstellungen" title="Rollen-Synchronisation" description="Verknüpft Dashboard-Rollen mit Discord-Rollen. Voraussetzung: Mitglieder haben eine verknüpfte Discord-ID und die Bot-Rolle steht über den zu vergebenden Rollen." />
      <RoleMapping
        enabled={settings?.roleSyncEnabled ?? false}
        roles={roles.map((r) => ({ id: r.id, name: r.name, color: r.color, discordRoleId: r.discordRoleId, members: r._count.users }))}
        discordRoles={discordRoles}
      />
    </>
  );
}
