"use client";

import { useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { ArrowDown, ArrowUp, ExternalLink, Handshake, ImageUp, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { ConfirmDialogTrigger } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { partnerHost, partnerLogoSrc, type Partner } from "@/lib/site/partners";
import { deletePartner, movePartner, savePartner, togglePartner } from "./actions";

type Item = Partner & { src: string };
type Draft = { id?: string; name: string; url: string; logo: string; description: string; enabled: boolean };
const EMPTY: Draft = { name: "", url: "https://", logo: "", description: "", enabled: true };

export function PartnersAdmin({ items }: { items: Item[] }) {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  // Neuer Schlüssel leert das Formular (auch das Datei-Feld) nach dem Speichern
  const [formKey, setFormKey] = useState(0);
  const reset = () => { setDraft(EMPTY); setFormKey((k) => k + 1); };

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <PartnerForm key={formKey} draft={draft} setDraft={setDraft} onDone={reset} />
      <Panel title={t("Partner ({0})", items.length)} description={t("Ausgeblendete Partner bleiben gespeichert, erscheinen aber nicht öffentlich.")}>
        {items.length ? (
          <div className="space-y-2.5">
            {items.map((p, i) => (
              <PartnerRow key={p.id} p={p} first={i === 0} last={i === items.length - 1} onEdit={() => { setDraft({ ...p }); setFormKey((k) => k + 1); }} />
            ))}
          </div>
        ) : (
          <EmptyState icon={Handshake} title={t("Noch keine Partner")} description={t("Lege links den ersten Partner an.")} />
        )}
      </Panel>
    </div>
  );
}

function PartnerForm({ draft, setDraft, onDone }: { draft: Draft; setDraft: (d: Draft) => void; onDone: () => void }) {
  const { run, pending } = useAction();
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });

  const upload = async (f: File | undefined) => {
    if (!f) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", f);
      const res = await fetch("/api/platform/partner-logo", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { logo?: string; error?: string };
      if (!res.ok || !json.logo) throw new Error(json.error ?? t("Upload fehlgeschlagen"));
      set({ logo: json.logo });
      toast.success(t("Logo hochgeladen – jetzt noch speichern."));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("Upload fehlgeschlagen"));
    } finally {
      setUploading(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    run(() => savePartner(draft), { onSuccess: onDone });
  };

  // Vorschau: hochgeladene Dateien sind erst nach dem Speichern öffentlich erreichbar
  const preview = draft.logo && !draft.logo.startsWith("upload:") ? draft.logo : draft.logo && draft.id ? partnerLogoSrc({ id: draft.id, logo: draft.logo }) : null;

  return (
    <Panel title={draft.id ? t("„{0}“ bearbeiten", draft.name) : t("Neuer Partner")} description={t("Am besten ein quadratisches Logo mit transparentem oder dunklem Hintergrund (PNG, WebP, JPG, max. 3 MB).")}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="pt-name">Name</Label>
          <Input id="pt-name" value={draft.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} placeholder="z. B. ForgeHost" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pt-url">Webseite</Label>
          <Input id="pt-url" type="url" value={draft.url} onChange={(e) => set({ url: e.target.value })} maxLength={300} placeholder="https://…" required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pt-desc">{t("Kurzbeschreibung")}</Label>
          <Textarea id="pt-desc" value={draft.description} onChange={(e) => set({ description: e.target.value })} rows={2} maxLength={200} placeholder={t("Ein Satz, der auf der Partnerseite steht.")} />
        </div>
        <div className="space-y-1.5">
          <Label>Logo</Label>
          <div className="flex items-center gap-3">
            <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-black/40">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" className="max-h-14 max-w-14 object-contain" />
              ) : draft.logo ? (
                <Pill tone="success">{t("Neu")}</Pill>
              ) : (
                <ImageUp className="size-5 text-muted-foreground" />
              )}
            </div>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            <Button type="button" variant="outline" size="sm" onClick={() => file.current?.click()} disabled={uploading}>
              <ImageUp className="size-4" /> {uploading ? t("Lädt hoch …") : draft.logo ? t("Anderes Logo") : t("Logo hochladen")}
            </Button>
          </div>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 text-sm">
          {t("Öffentlich anzeigen")}
          <Switch checked={draft.enabled} onCheckedChange={(v) => set({ enabled: v })} />
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={pending || uploading || !draft.logo}>
            {draft.id ? t("Speichern") : <><Plus className="size-4" /> {t("Partner hinzufügen")}</>}
          </Button>
          {draft.id && <Button type="button" variant="ghost" onClick={onDone}>{t("Abbrechen")}</Button>}
        </div>
      </form>
    </Panel>
  );
}

function PartnerRow({ p, first, last, onEdit }: { p: Item; first: boolean; last: boolean; onEdit: () => void }) {
  const { run, pending } = useAction();
  return (
    <div className={`flex items-center gap-3 rounded-xl border border-border bg-card/40 p-3 ${p.enabled ? "" : "opacity-60"}`}>
      <div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-black/40">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.src} alt="" className="max-h-10 max-w-10 object-contain" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium">{p.name}</span>
          {!p.enabled && <Pill>{t("Ausgeblendet")}</Pill>}
        </div>
        <a href={p.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          {partnerHost(p.url)} <ExternalLink className="size-3" />
        </a>
      </div>
      <Switch checked={p.enabled} disabled={pending} onCheckedChange={(v) => run(() => togglePartner({ id: p.id, enabled: v }))} aria-label={t("Öffentlich anzeigen")} />
      <div className="flex">
        <Button type="button" variant="ghost" size="icon" disabled={first || pending} onClick={() => run(() => movePartner({ id: p.id, dir: "up" }))} aria-label={t("Nach oben")}>
          <ArrowUp className="size-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" disabled={last || pending} onClick={() => run(() => movePartner({ id: p.id, dir: "down" }))} aria-label={t("Nach unten")}>
          <ArrowDown className="size-4" />
        </Button>
        <Button type="button" variant="ghost" size="icon" onClick={onEdit} aria-label={t("Bearbeiten")}>
          <Pencil className="size-4" />
        </Button>
        <ConfirmDialogTrigger title={t("„{0}“ entfernen?", p.name)} description={t("Der Partner verschwindet von der Startseite und der Partnerseite.")} confirmLabel={t("Entfernen")} pending={pending} onConfirm={() => run(() => deletePartner({ id: p.id }))}>
          <Button type="button" variant="ghost" size="icon" aria-label={t("Entfernen")}>
            <Trash2 className="size-4" />
          </Button>
        </ConfirmDialogTrigger>
      </div>
    </div>
  );
}
