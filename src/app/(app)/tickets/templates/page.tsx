import type { Metadata } from "next";
import { t as tt } from "@/lib/i18n";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { PageHeader } from "@/components/common/page";
import { TemplateManager } from "./template-manager";

export const metadata: Metadata = { get title() { return tt("Antwortvorlagen"); } };

export default async function TicketTemplatesPage() {
  const user = await requirePermission("tickets.reply");
  const [templates, categories] = await Promise.all([
    db.ticketTemplate.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], include: { category: true } }),
    db.ticketCategory.findMany({ orderBy: { position: "asc" } }),
  ]);
  return (
    <>
      <Link href="/tickets" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {tt("Alle Tickets")}
      </Link>
      <PageHeader
        title={tt("Antwortvorlagen")}
        description={tt("Fertige Texte für Ticket-Antworten. Im Antwortfeld eines Tickets über „Vorlage“ einfügen – Platzhalter werden automatisch ersetzt.")}
      />
      <TemplateManager
        canEdit={hasPerm(user, "tickets.edit")}
        categories={categories.map((c) => ({ id: c.id, label: `${c.emoji ?? ""} ${c.label}`.trim() }))}
        templates={templates.map((t) => ({ id: t.id, name: t.name, content: t.content, categoryId: t.categoryId, categoryLabel: t.category ? `${t.category.emoji ?? ""} ${t.category.label}`.trim() : null, position: t.position }))}
      />
    </>
  );
}
