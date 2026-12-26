"use client";

import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import { useState } from "react";
import { Download, FolderCog, Loader2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { deleteDocument, deleteDocumentAttachment, deleteDocumentCategory, saveDocument, saveDocumentCategory } from "./actions";

type Opt = { id: string; name: string };
type Doc = { id: string; title: string; description: string | null; content: string | null; categoryId: string | null; allowedRoleIds: string[] };

export function DocumentEditButton({ doc, categories, roles }: { doc?: Doc; categories: Opt[]; roles: Opt[] }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  const router = useRouter();
  return (
    <>
      {doc ? <Button variant="secondary" onClick={() => setOpen(true)}><Pencil /> {t("Bearbeiten")}</Button> : <Button onClick={() => setOpen(true)}><Plus /> {t("Dokument")}</Button>}
      <FormDialog
        open={open} onOpenChange={setOpen} wide pending={pending} title={doc ? t("Dokument bearbeiten") : t("Neues Dokument")}
        onSubmit={(fd) =>
          run(
            () => saveDocument({
              id: doc?.id, title: String(fd.get("title") ?? ""), description: String(fd.get("description") ?? "") || undefined, content: String(fd.get("content") ?? "") || undefined,
              categoryId: String(fd.get("categoryId") ?? "") || undefined, allowedRoleIds: fd.getAll("allowedRoleIds").map(String),
            }),
            { onSuccess: (r) => { setOpen(false); const id = (r as { data?: { id: string } }).data?.id; if (!doc && id) router.push(`/documents/${id}`); } },
          )
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label={t("Titel")} htmlFor="title"><Input id="title" name="title" required maxLength={150} defaultValue={doc?.title} /></FormRow>
          <FormRow label={t("Kategorie")} htmlFor="categoryId">
            <NativeSelect id="categoryId" name="categoryId" defaultValue={doc?.categoryId ?? ""}>
              <option value="">{t("Ohne Kategorie")}</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
          </FormRow>
        </div>
        <FormRow label={t("Kurzbeschreibung")} htmlFor="description"><Input id="description" name="description" maxLength={500} defaultValue={doc?.description ?? ""} /></FormRow>
        <FormRow label={t("Inhalt")} htmlFor="content" hint={t("Änderungen am Inhalt erhöhen die Versionsnummer.")}><Textarea id="content" name="content" rows={12} defaultValue={doc?.content ?? ""} className="font-mono text-[13px]" /></FormRow>
        <FormRow label={t("Sichtbar für Rollen")} hint={t("Keine Auswahl = alle mit Dokumentzugriff. Dokument-Manager sehen immer alles.")}>
          <div className="grid max-h-40 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
            {roles.map((r) => (
              <label key={r.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="allowedRoleIds" value={r.id} defaultChecked={doc?.allowedRoleIds.includes(r.id)} className="accent-white" /> {r.name}</label>
            ))}
          </div>
        </FormRow>
      </FormDialog>
    </>
  );
}

export function DocumentDeleteButton({ id }: { id: string }) {
  const { run, pending } = useAction();
  return (
    <ConfirmButton title={t("Dokument löschen?")} description={t("Das Dokument und alle Dateien werden unwiderruflich gelöscht.")} pending={pending} size="default" onConfirm={() => run(() => deleteDocument({ id }))}>
      <Trash2 /> {t("Löschen")}
    </ConfirmButton>
  );
}

export function DocumentAttachments({ documentId, files, canManage }: { documentId: string; files: { id: string; filename: string; size: number }[]; canManage: boolean }) {
  const [uploading, setUploading] = useState(false);
  const { run, pending } = useAction();
  const router = useRouter();
  const upload = async (file: File) => {
    setUploading(true);
    const fd = new FormData();
    fd.set("file", file);
    fd.set("target", "document");
    fd.set("targetId", documentId);
    const res = await fetch("/api/uploads", { method: "POST", body: fd });
    setUploading(false);
    if (!res.ok) return toast.error((await res.json().catch(() => null))?.error ?? t("Upload fehlgeschlagen"));
    toast.success(t("Datei hochgeladen"));
    router.refresh();
  };
  return (
    <div className="space-y-2">
      {files.map((f) => (
        <div key={f.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
          <a href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" className="min-w-0 truncate hover:text-brand">{f.filename}</a>
          <div className="flex shrink-0 items-center gap-1">
            <span className="text-xs text-muted-foreground">{Math.max(1, Math.round(f.size / 1024))} KB</span>
            <Button size="icon-sm" variant="ghost" asChild aria-label={t("Herunterladen")}><a href={`/api/files/${f.id}?download`}><Download /></a></Button>
            {canManage && <ConfirmButton title={t("Datei entfernen?")} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteDocumentAttachment({ id: f.id }))}><Trash2 /></ConfirmButton>}
          </div>
        </div>
      ))}
      {!files.length && <p className="text-sm text-muted-foreground">{t("Keine Dateien.")}</p>}
      {canManage && (
        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground hover:text-foreground">
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} {t("Datei hochladen")}
          <input type="file" className="hidden" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        </label>
      )}
    </div>
  );
}

export function CategoryManager({ categories }: { categories: (Opt & { count: number })[] }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const { run, pending } = useAction();
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}><FolderCog /> {t("Kategorien")}</Button>
      <FormDialog open={open} onOpenChange={setOpen} title={t("Dokumentkategorien")} submitLabel={t("Hinzufügen")} pending={pending}
        onSubmit={() => run(() => saveDocumentCategory({ name }), { onSuccess: () => setName("") })}
      >
        <ul className="divide-y rounded-lg border">
          {categories.map((c) => (
            <li key={c.id} className="flex items-center justify-between px-3 py-2 text-sm">
              <span>{c.name} <span className="text-xs text-muted-foreground">({c.count})</span></span>
              <ConfirmButton title={t("Kategorie „{0}“ löschen?", c.name)} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteDocumentCategory({ id: c.id }))}><Trash2 /></ConfirmButton>
            </li>
          ))}
        </ul>
        <FormRow label={t("Neue Kategorie")} htmlFor="catname"><Input id="catname" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></FormRow>
      </FormDialog>
    </>
  );
}
