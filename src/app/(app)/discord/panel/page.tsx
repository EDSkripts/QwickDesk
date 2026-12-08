import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { PageHeader } from "@/components/common/page";
import { PanelEditor } from "../discord-client";

export const metadata: Metadata = { title: "Ticketpanel" };

export default async function PanelPage() {
  await requirePermission("discord.manage");
  const [{ settings: s, channels, roles }, categories] = await Promise.all([
    loadGuildCache(),
    db.ticketCategory.findMany({ orderBy: { position: "asc" }, include: { _count: { select: { tickets: true } } } }),
  ]);
  return (
    <>
      <PageHeader kicker="Integration" title="Ticketpanel" description="Die Nachricht mit Auswahlmenü, über die Nutzer in Discord Tickets eröffnen." />
      <PanelEditor
        published={!!s?.panelMessageId}
        panel={{ panelChannelId: s?.panelChannelId ?? null, panelTitle: s?.panelTitle ?? "Support & Anliegen", panelDescription: s?.panelDescription ?? "", panelColor: s?.panelColor ?? "#3b82f6" }}
        categories={categories.map((c) => ({ id: c.id, key: c.key, label: c.label, description: c.description, emoji: c.emoji, discordCategoryId: c.discordCategoryId, supportRoleIds: c.supportRoleIds, active: c.active, count: c._count.tickets }))}
        channels={channels} roles={roles}
      />
    </>
  );
}
