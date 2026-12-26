import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { parseEscalation } from "@/lib/ticket-escalation";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { PageHeader } from "@/components/common/page";
import { TicketPanelEditor } from "./panel-editor";
import { parseSupportHours } from "@/lib/support-hours";

export const metadata: Metadata = { get title() { return t("Ticket-Panel"); } };

const OPEN = ["OPEN", "IN_PROGRESS", "WAITING"] as const;

export default async function TicketPanelPage() {
  const [{ settings: s, channels, roles, guild }, categories, counts, assets] = await Promise.all([
    loadGuildCache(),
    db.ticketCategory.findMany({ orderBy: { position: "asc" }, include: { _count: { select: { tickets: true } } } }),
    db.ticket.groupBy({ by: ["categoryId"], where: { status: { in: [...OPEN] } }, _count: true }),
    db.botAsset.findMany({ where: { kind: "image" }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <>
      <PageHeader kicker={t("Bot-Einstellungen")} title={t("Ticket-Panel")} description={t("Die Nachricht, über die User in Discord Tickets eröffnen – mit Kategorien, Hinweisen, Live-Auslastung und Banner.")} />
      <TicketPanelEditor
        serverName={guild?.name ?? t("Mein Server")}
        published={!!s?.panelMessageId}
        panelUpdatedAt={s?.panelUpdatedAt?.toISOString() ?? null}
        panel={{
          panelChannelId: s?.panelChannelId ?? null,
          panelTitle: s?.panelTitle ?? "🎫 TICKET SYSTEM",
          panelDescription: s?.panelDescription ?? "",
          panelColor: s?.panelColor ?? "#3f90ff",
          panelRules: s?.panelRules ?? "",
          panelSignature: s?.panelSignature ?? "",
          panelShowLoad: s?.panelShowLoad ?? true,
          panelLoadText: s?.panelLoadText ?? "",
          panelShowLogo: s?.panelShowLogo ?? true,
          panelBannerAssetId: s?.panelBannerAssetId ?? null,
          panelLogoAssetId: s?.panelLogoAssetId ?? null,
          supportHoursEnabled: s?.supportHoursEnabled ?? false,
          supportHours: parseSupportHours(s?.supportHours),
          supportOutsideMode: s?.supportOutsideMode === "block" ? "block" : "info",
          supportOutsideText: s?.supportOutsideText ?? "",
          ticketCreatorCanClose: s?.ticketCreatorCanClose ?? true,
          ticketAutoArchiveMinutes: s?.ticketAutoArchiveMinutes ?? 1,
          ticketEscalation: parseEscalation(s?.ticketEscalation),
        }}
        categories={categories.map((c) => ({
          id: c.id, key: c.key, label: c.label, description: c.description, emoji: c.emoji, discordCategoryId: c.discordCategoryId, supportRoleIds: c.supportRoleIds,
          active: c.active, count: c._count.tickets, panelText: c.panelText, maxOpen: c.maxOpen, blockWhenFull: c.blockWhenFull, open: counts.find((x) => x.categoryId === c.id)?._count ?? 0,
        }))}
        assets={assets.map((a) => ({ id: a.id, name: a.name, kind: a.kind, size: a.size }))}
        channels={channels} roles={roles}
      />
    </>
  );
}
