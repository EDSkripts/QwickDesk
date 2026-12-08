import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Lock, Paperclip } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { documentWhere } from "@/lib/server/documents";
import { EmptyState, PageHeader, Pill } from "@/components/common/page";
import { FilterBar } from "@/components/common/filter-bar";
import { displayName, fmtRelative } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { CategoryManager, DocumentEditButton } from "./document-client";

export const metadata: Metadata = { title: "Dokumente" };

export default async function DocumentsPage({ searchParams }: PageArgs) {
  const user = await requirePermission("documents.view");
  const manage = hasPerm(user, "documents.manage");
  const params = await searchParams;
  const q = sp(params, "q");
  const categoryId = sp(params, "category");
  const where: Prisma.DocumentWhereInput = {
    AND: [
      documentWhere(user),
      categoryId ? { categoryId } : {},
      q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { content: { contains: q, mode: "insensitive" } }] } : {},
    ],
  };
  const [docs, categories, roles] = await Promise.all([
    db.document.findMany({ where, include: { category: true, author: true, _count: { select: { attachments: true } } }, orderBy: { updatedAt: "desc" } }),
    db.documentCategory.findMany({ orderBy: { position: "asc" }, include: { _count: { select: { documents: true } } } }),
    manage ? db.role.findMany({ orderBy: { position: "desc" } }) : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        kicker="Wissen"
        title="Dokumente"
        description="Richtlinien, Anleitungen und Vorlagen – sichtbar je nach Rolle."
        actions={manage && (
          <div className="flex gap-2">
            <CategoryManager categories={categories.map((c) => ({ id: c.id, name: c.name, count: c._count.documents }))} />
            <DocumentEditButton categories={categories.map((c) => ({ id: c.id, name: c.name }))} roles={roles.map((r) => ({ id: r.id, name: r.name }))} />
          </div>
        )}
      />
      <FilterBar searchPlaceholder="Titel oder Inhalt …" filters={[{ key: "category", label: "Alle Kategorien", options: categories.map((c) => ({ value: c.id, label: c.name })) }]} />
      {docs.length === 0 ? (
        <div className="nx-card"><EmptyState icon={FileText} title="Keine Dokumente" description={manage ? "Lege das erste Dokument an." : "Für deine Rolle sind noch keine Dokumente freigegeben."} /></div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {docs.map((d) => (
            <Link key={d.id} href={`/documents/${d.id}`} className="nx-card nx-hover group flex flex-col p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="grid size-9 place-items-center rounded-lg border bg-white/[0.03]"><FileText className="size-4 text-brand" /></span>
                <div className="flex gap-1.5">
                  {d.allowedRoleIds.length > 0 && <Pill><Lock className="size-3" /> eingeschränkt</Pill>}
                  {d.category && <Pill>{d.category.name}</Pill>}
                </div>
              </div>
              <h3 className="font-medium group-hover:text-brand">{d.title}</h3>
              {d.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{d.description}</p>}
              <div className="mt-auto flex items-center gap-3 pt-4 text-xs text-muted-foreground">
                <span>v{d.version}</span>
                <span>{displayName(d.author)}</span>
                <span>{fmtRelative(d.updatedAt)}</span>
                {d._count.attachments > 0 && <span className="inline-flex items-center gap-1"><Paperclip className="size-3" />{d._count.attachments}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
