import type { Metadata } from "next";
import { t as tt } from "@/lib/i18n";
import Link from "next/link";
import { Inbox, MessageSquare } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { EmptyState, PageHeader, Pill, StatusPill } from "@/components/common/page";
import { FilterBar, Pagination } from "@/components/common/filter-bar";
import { LiveRefresh } from "@/components/shell/live-refresh";
import { LABELS, ticketName, fmtRelative, ticketNo } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { cn } from "@/lib/utils";
import { OPEN_STATUSES } from "@/lib/services/tickets";
import { CreateTicketButton } from "./ticket-client";

export const metadata: Metadata = { title: "Tickets" };

const PAGE_SIZE = 25;
const VIEWS = [
  { key: "", get label() { return tt("Alle"); } },
  { key: "open", get label() { return tt("Offen"); } },
  { key: "mine", get label() { return tt("Meine"); } },
  { key: "unassigned", get label() { return tt("Nicht zugewiesen"); } },
  { key: "closed", get label() { return tt("Geschlossen"); } },
  { key: "archived", get label() { return tt("Archiv"); } },
] as const;

export default async function TicketsPage({ searchParams }: PageArgs) {
  const user = await requirePermission("tickets.view");
  const params = await searchParams;
  const view = sp(params, "view") ?? "";
  const q = sp(params, "q");
  const categoryId = sp(params, "category");
  const priority = sp(params, "priority");
  const assigneeId = sp(params, "assignee");
  const page = Math.max(1, Number(sp(params, "page") ?? 1) || 1);

  const viewWhere: Prisma.TicketWhereInput =
    view === "open" ? { status: { in: OPEN_STATUSES } }
      : view === "mine" ? { assigneeId: user.id, status: { in: OPEN_STATUSES } }
        : view === "unassigned" ? { assigneeId: null, status: { in: OPEN_STATUSES } }
          : view === "closed" ? { status: "CLOSED" }
            : view === "archived" ? { status: "ARCHIVED" }
              : { status: { not: "ARCHIVED" } };
  const qNum = q && /^#?\d+$/.test(q) ? Number(q.replace("#", "")) : null;
  const tebexOwners = q && q.length >= 3 ? (await db.ticketCustomer.findMany({ where: { tebexId: { contains: q } }, select: { discordId: true }, take: 50 })).map((c) => c.discordId) : [];
  const where: Prisma.TicketWhereInput = {
    ...viewWhere,
    ...(categoryId ? { categoryId } : {}),
    ...(priority ? { priority: priority as never } : {}),
    ...(assigneeId ? { assigneeId } : {}),
    ...(q
      ? {
          OR: [
            ...(qNum ? [{ number: qNum }] : []),
            { subject: { contains: q } },
            { creatorName: { contains: q } },
            { creatorDiscordId: { contains: q } },
            ...(tebexOwners.length ? [{ creatorDiscordId: { in: tebexOwners } }] : []),
          ],
        }
      : {}),
  };

  const [tickets, total, categories, staff, counts] = await Promise.all([
    db.ticket.findMany({
      where,
      include: { category: true, assignee: true, _count: { select: { messages: { where: { source: { not: "SYSTEM" } } } } } },
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.ticket.count({ where }),
    db.ticketCategory.findMany({ orderBy: { position: "asc" } }),
    db.user.findMany({ where: { status: "ACTIVE", role: { OR: [{ position: { gte: 1000 } }, { permissions: { some: { permissionKey: "tickets.reply" } } }] } }, orderBy: { username: "asc" } }),
    db.ticket.groupBy({ by: ["status"], _count: true }),
  ]);
  const countOf = (s: string[]) => counts.filter((c) => s.includes(c.status)).reduce((a, c) => a + c._count, 0);

  return (
    <>
      <LiveRefresh intervalMs={20_000} />
      <PageHeader
        kicker="Support"
        title="Tickets"
        description={tt("{0} offen · {1} geschlossen · synchronisiert mit Discord", countOf(OPEN_STATUSES), countOf(["CLOSED"]))}
        actions={hasPerm(user, "tickets.edit") && <CreateTicketButton categories={categories.filter((c) => c.active).map((c) => ({ id: c.id, label: `${c.emoji ?? ""} ${c.label}`.trim() }))} />}
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {VIEWS.map((v) => (
          <Link
            key={v.key}
            href={v.key ? `/tickets?view=${v.key}` : "/tickets"}
            className={cn("rounded-lg border px-3 py-1.5 text-sm transition-colors", view === v.key ? "border-white/20 bg-white/[0.07] text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {v.label}
          </Link>
        ))}
      </div>

      <FilterBar
        searchPlaceholder={tt("Nummer, Betreff, Ersteller, Tebex-ID …")}
        filters={[
          { key: "category", label: tt("Alle Kategorien"), options: categories.map((c) => ({ value: c.id, label: c.label })) },
          { key: "priority", label: tt("Alle Prioritäten"), options: Object.entries(LABELS.priority).map(([value, label]) => ({ value, label })) },
          { key: "assignee", label: tt("Alle Bearbeiter"), options: staff.map((u) => ({ value: u.id, label: ticketName(u) })) },
        ]}
      />

      <div className="nx-card overflow-hidden">
        {tickets.length === 0 ? (
          <EmptyState icon={Inbox} title={tt("Keine Tickets")} description={tt("Für diese Ansicht gibt es keine Tickets. Neue Tickets entstehen über das Discord-Ticketpanel oder hier im Dashboard.")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-5 py-3 font-medium">Ticket</th>
                  <th className="px-3 py-3 font-medium">{tt("Kategorie")}</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">{tt("Priorität")}</th>
                  <th className="px-3 py-3 font-medium">{tt("Bearbeiter")}</th>
                  <th className="px-5 py-3 text-right font-medium">{tt("Aktualisiert")}</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id} className="group border-b border-border/60 transition-colors last:border-0 hover:bg-white/[0.02]">
                    <td className="max-w-[340px] px-5 py-3">
                      <Link href={`/tickets/${t.number}`} className="block">
                        <span className="flex items-center gap-2">
                          <span className="nx-num text-xs text-muted-foreground">{ticketNo(t.number)}</span>
                          <span className="truncate font-medium group-hover:text-brand">{t.subject}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                          {t.creatorName} · {LABELS.source[t.source]}
                          <span className="inline-flex items-center gap-1"><MessageSquare className="size-3" />{t._count.messages}</span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">{t.category.emoji} {t.category.label}</td>
                    <td className="px-3 py-3"><StatusPill status={t.status} label={LABELS.ticketStatus[t.status]} /></td>
                    <td className="px-3 py-3"><StatusPill status={t.priority} label={LABELS.priority[t.priority]} /></td>
                    <td className="px-3 py-3 text-muted-foreground">{t.assignee ? ticketName(t.assignee) : <Pill>{tt("offen")}</Pill>}</td>
                    <td className="px-5 py-3 text-right text-muted-foreground">{fmtRelative(t.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Pagination page={page} pageCount={Math.ceil(total / PAGE_SIZE)} />
    </>
  );
}
