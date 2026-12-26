import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { requirePermission } from "@/lib/auth/dal";
import { currentTenant, db } from "@/lib/server/db";
import { PageHeader } from "@/components/common/page";
import { PERMISSIONS, OWNER_POSITION, can, type PermissionKey } from "@/lib/permissions";
import { RolesManager } from "./roles-client";

export const metadata: Metadata = { get title() { return t("Rollen & Rechte"); } };

export default async function RolesPage() {
  const user = await requirePermission("roles.manage");
  const roles = await db.role.findMany({
    orderBy: { position: "desc" },
    include: { permissions: true, _count: { select: { users: true } } },
  });

  const groups = new Map<string, { key: PermissionKey; label: string }[]>();
  // Team-Rechte von QwickDesk gibt es nur in der Hauptverwaltung, nicht in den Rollen eines Servers
  const inServer = !!currentTenant();
  for (const [key, p] of Object.entries(PERMISSIONS)) {
    if (inServer && p.group === t("Plattform")) continue;
    const list = groups.get(p.group) ?? [];
    list.push({ key: key as PermissionKey, label: p.label });
    groups.set(p.group, list);
  }

  return (
    <>
      <PageHeader kicker="Team" title={t("Rollen & Rechte")} description={t("Lege fest, wer welche Module sehen und bearbeiten darf. Änderungen greifen sofort.")} />
      <RolesManager
        roles={roles.map((r) => ({
          id: r.id, name: r.name, description: r.description, color: r.color, position: r.position, isSystem: r.isSystem,
          discordRoleId: r.discordRoleId, userCount: r._count.users, permissions: r.permissions.map((p) => p.permissionKey),
          editable: !r.isSystem && r.position < OWNER_POSITION && (user.role.position >= OWNER_POSITION || r.position < user.role.position),
        }))}
        groups={[...groups.entries()].map(([group, items]) => ({ group, items: items.map((i) => ({ ...i, grantable: can(user.access, i.key) })) }))}
        maxPosition={user.role.position >= OWNER_POSITION ? 999 : user.role.position - 1}
      />
    </>
  );
}
