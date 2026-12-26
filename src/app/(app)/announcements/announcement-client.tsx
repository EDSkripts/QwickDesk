"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { LABELS } from "@/lib/format";
import { deleteAnnouncement, markAnnouncementRead, saveAnnouncement } from "./actions";

type A = { id: string; title: string; content: string; priority: "NORMAL" | "IMPORTANT" | "CRITICAL"; pinned: boolean; notifyDiscord: boolean; publishedAt: string; expiresAt: string | null };

/** ISO → Wert für <input type="datetime-local"> in lokaler Zeit */
const toLocal = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Markiert angezeigte Ankündigungen einmalig als gelesen (ohne Seitenneuladen). */
export function MarkRead({ ids }: { ids: string[] }) {
  const sent = useRef("");
  useEffect(() => {
    const key = ids.join(",");
    if (!ids.length || sent.current === key) return;
    sent.current = key;
    void markAnnouncementRead({ ids });
  }, [ids]);
  return null;
}

function AnnouncementForm({ a, open, onOpenChange }: { a?: A; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { run, pending } = useAction();
  return (
    <FormDialog
      open={open} onOpenChange={onOpenChange} wide pending={pending} title={a ? t("Ankündigung bearbeiten") : t("Neue Ankündigung")} submitLabel={a ? t("Speichern") : t("Veröffentlichen")}
      onSubmit={(fd) => {
        const o = formObject(fd) as Record<string, unknown>;
        o.pinned = fd.get("pinned") === "on" ? "true" : "";
        o.notifyDiscord = fd.get("notifyDiscord") === "on" ? "true" : "";
        for (const k of ["publishedAt", "expiresAt"]) if (o[k]) o[k] = new Date(String(o[k])).toISOString();
        run(() => saveAnnouncement({ ...o, id: a?.id } as never), { onSuccess: () => onOpenChange(false) });
      }}
    >
      <FormRow label={t("Titel")} htmlFor="title"><Input id="title" name="title" defaultValue={a?.title} required maxLength={150} /></FormRow>
      <FormRow label={t("Inhalt")} htmlFor="content"><Textarea id="content" name="content" defaultValue={a?.content} required rows={8} maxLength={8000} /></FormRow>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormRow label={t("Priorität")} htmlFor="priority">
          <NativeSelect id="priority" name="priority" defaultValue={a?.priority ?? "NORMAL"}>
            {Object.entries(LABELS.announcementPriority).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </NativeSelect>
        </FormRow>
        <FormRow label={t("Veröffentlichen ab")} htmlFor="publishedAt" hint="leer = sofort"><Input id="publishedAt" name="publishedAt" type="datetime-local" defaultValue={toLocal(a?.publishedAt)} /></FormRow>
        <FormRow label={t("Läuft ab")} htmlFor="expiresAt" hint="optional"><Input id="expiresAt" name="expiresAt" type="datetime-local" defaultValue={toLocal(a?.expiresAt)} /></FormRow>
      </div>
      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-3 text-sm"><Switch name="pinned" defaultChecked={a?.pinned} /> {t("Oben anheften")}</label>
        {!a && <label className="flex items-center gap-3 text-sm"><Switch name="notifyDiscord" /> {t("Im Discord-Ankündigungskanal posten")}</label>}
      </div>
    </FormDialog>
  );
}

export function CreateAnnouncementButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus /> {t("Ankündigung")}</Button>
      <AnnouncementForm open={open} onOpenChange={setOpen} />
    </>
  );
}

export function AnnouncementActions({ a }: { a: A }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  return (
    <div className="flex gap-1">
      <Button size="icon-sm" variant="ghost" aria-label={t("Bearbeiten")} onClick={() => setOpen(true)}><Pencil /></Button>
      <ConfirmButton title={t("Ankündigung löschen?")} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteAnnouncement({ id: a.id }))}><Trash2 /></ConfirmButton>
      <AnnouncementForm a={a} open={open} onOpenChange={setOpen} />
    </div>
  );
}
