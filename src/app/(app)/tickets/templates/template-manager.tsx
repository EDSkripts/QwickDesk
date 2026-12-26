"use client";

import { useState } from "react";
import { t as tt } from "@/lib/i18n";
import { FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { EmptyState, Pill } from "@/components/common/page";
import { TEMPLATE_PLACEHOLDERS } from "@/lib/ticket-templates";
import { deleteTemplate, saveTemplate } from "../actions";

export type TemplateRow = { id: string; name: string; content: string; categoryId: string | null; categoryLabel: string | null; position: number };

export function TemplateManager({ templates, categories, canEdit }: { templates: TemplateRow[]; categories: { id: string; label: string }[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<TemplateRow | "new" | null>(null);
  const { run, pending } = useAction();
  const current = editing === "new" ? null : editing;

  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setEditing("new")}><Plus /> {tt("Neue Vorlage")}</Button>
        </div>
      )}

      {templates.length === 0 ? (
        <div className="nx-card"><EmptyState icon={FileText} title={tt("Noch keine Vorlagen")} description={canEdit ? tt("Leg deine erste Vorlage an.") : tt("Ein Teammitglied mit Bearbeitungsrecht kann Vorlagen anlegen.")} /></div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {templates.map((t) => (
            <div key={t.id} className="nx-card flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{t.name}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">{t.categoryLabel ? <Pill>{t.categoryLabel}</Pill> : <Pill tone="neutral">{tt("alle Kategorien")}</Pill>}</div>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 gap-1">
                    <Button size="icon-sm" variant="ghost" aria-label={`${t.name} bearbeiten`} onClick={() => setEditing(t)}><Pencil /></Button>
                    <ConfirmButton title={tt("Vorlage „{0}“ löschen?", t.name)} variant="ghost" size="icon-sm" onConfirm={() => run(() => deleteTemplate({ id: t.id }))}><Trash2 /></ConfirmButton>
                  </div>
                )}
              </div>
              <p className="line-clamp-6 whitespace-pre-wrap break-words text-sm text-muted-foreground">{t.content}</p>
            </div>
          ))}
        </div>
      )}

      <div className="nx-card p-4 text-sm">
        <p className="mb-2 font-medium">{tt("Platzhalter")}</p>
        <ul className="grid gap-1 text-muted-foreground sm:grid-cols-2">
          {TEMPLATE_PLACEHOLDERS.map((p) => <li key={p.key}><code className="text-foreground">{`{${p.key}}`}</code> – {p.label}</li>)}
        </ul>
      </div>

      <FormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={current ? tt("Vorlage bearbeiten") : tt("Neue Vorlage")}
        wide
        pending={pending}
        onSubmit={(fd) => run(() => saveTemplate({ ...(formObject(fd) as { name: string; content: string; categoryId?: string; position?: string }), id: current?.id }), { onSuccess: () => setEditing(null) })}
      >
        <div className="space-y-4" key={current?.id ?? "new"}>
          <FormRow label="Name" htmlFor="tpl-name"><Input id="tpl-name" name="name" defaultValue={current?.name} maxLength={100} required placeholder={tt("z. B. Begrüßung")} /></FormRow>
          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <FormRow label={tt("Kategorie")} htmlFor="tpl-cat" hint={tt("Vorlagen der Ticket-Kategorie stehen im Ticket ganz oben.")}>
              <NativeSelect id="tpl-cat" name="categoryId" defaultValue={current?.categoryId ?? ""}>
                <option value="">{tt("Alle Kategorien")}</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </NativeSelect>
            </FormRow>
            <FormRow label={tt("Reihenfolge")} htmlFor="tpl-pos"><Input id="tpl-pos" name="position" type="number" min={0} max={999} defaultValue={current?.position ?? templates.length} /></FormRow>
          </div>
          <FormRow label="Text" htmlFor="tpl-content" hint={tt("Platzhalter: {0}", TEMPLATE_PLACEHOLDERS.map((p) => `{${p.key}}`).join(", "))}>
            <Textarea id="tpl-content" name="content" defaultValue={current?.content} rows={9} maxLength={4000} required />
          </FormRow>
        </div>
      </FormDialog>
    </div>
  );
}
