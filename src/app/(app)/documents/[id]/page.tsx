import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Paperclip } from "lucide-react";
import { hasPerm, requirePermission } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { canSeeDocument } from "@/lib/server/documents";
import { Panel, Pill } from "@/components/common/page";
import { displayName, fmtDateTime } from "@/lib/format";
import type { PageArgs } from "@/lib/types";
import { DocumentAttachments, DocumentEditButton, DocumentDeleteButton } from "../document-client";

export const metadata: Metadata = { get title() { return t("Dokument"); } };

export default async function DocumentPage({ params }: PageArgs<{ id: string }>) {
  const user = await requirePermission("documents.view");
  const { id } = await params;
  const doc = await db.document.findUnique({ where: { id }, include: { category: true, author: true, attachments: { orderBy: { createdAt: "asc" } } } });
  if (!doc || !canSeeDocument(user, doc)) notFound();
  const manage = hasPerm(user, "documents.manage");
  const [categories, roles] = manage ? await Promise.all([db.documentCategory.findMany({ orderBy: { position: "asc" } }), db.role.findMany({ orderBy: { position: "desc" } })]) : [[], []];
  const roleNames = roles.filter((r) => doc.allowedRoleIds.includes(r.id)).map((r) => r.name);

  return (
    <>
      <Link href="/documents" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> {t("Alle Dokumente")}</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{doc.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {doc.category?.name ?? t("Ohne Kategorie")} {t("· Version")} {doc.version} {t("· zuletzt geändert")} {fmtDateTime(doc.updatedAt)} · {displayName(doc.author)}
          </p>
          {manage && <div className="mt-2 flex flex-wrap gap-1.5">{doc.allowedRoleIds.length ? roleNames.map((r) => <Pill key={r}>{r}</Pill>) : <Pill tone="success">{t("für alle mit Dokumentzugriff")}</Pill>}</div>}
        </div>
        {manage && (
          <div className="flex gap-2">
            <DocumentEditButton
              doc={{ id: doc.id, title: doc.title, description: doc.description, content: doc.content, categoryId: doc.categoryId, allowedRoleIds: doc.allowedRoleIds }}
              categories={categories.map((c) => ({ id: c.id, name: c.name }))} roles={roles.map((r) => ({ id: r.id, name: r.name }))}
            />
            <DocumentDeleteButton id={doc.id} />
          </div>
        )}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="nx-card p-6">
          {doc.description && <p className="mb-4 text-sm text-muted-foreground">{doc.description}</p>}
          {doc.content ? <div className="whitespace-pre-wrap break-words text-sm leading-7">{doc.content}</div> : <p className="text-sm text-muted-foreground">{t("Kein Textinhalt – siehe Dateien.")}</p>}
        </div>
        <Panel title={t("Dateien")} actions={<Paperclip className="size-4 text-muted-foreground" />}>
          <DocumentAttachments documentId={doc.id} canManage={manage} files={doc.attachments.map((a) => ({ id: a.id, filename: a.filename, size: a.size }))} />
        </Panel>
      </div>
    </>
  );
}
