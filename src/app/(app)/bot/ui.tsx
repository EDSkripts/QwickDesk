"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Music, Plus, RefreshCw, Save, Send, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { Panel, Pill } from "@/components/common/page";
import { cn } from "@/lib/utils";
import { MODULES, type ModuleKey } from "@/lib/bot/modules";
import { deleteAsset, publishModule, saveModuleConfig, syncGuildNow, toggleModule } from "./actions";
import { BotIcon } from "./bot-nav";

export type Channel = { id: string; name: string; type: string; parentId: string | null };
export type DRole = { id: string; name: string; color: string };
export type Asset = { id: string; name: string; kind: string; size: number };
export type Guild = { channels: Channel[]; roles: DRole[] };

// ───────────── Kopf mit Aktivierungsschalter ─────────────

export function ModuleHeader({ moduleKey, enabled, children }: { moduleKey: ModuleKey; enabled: boolean; children?: React.ReactNode }) {
  const { run, pending } = useAction();
  const m = MODULES[moduleKey];
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border bg-white/[0.03]"><BotIcon name={m.icon} className="size-5 text-brand" /></span>
        <div className="min-w-0">
          <h1 className="font-heading text-xl font-semibold tracking-tight">{m.label}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{m.description}</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        {children}
        <label className={cn("flex items-center gap-2.5 rounded-full border px-3 py-1.5 text-sm", enabled ? "border-success/40 bg-success/10" : "")}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <span className={cn("size-2 rounded-full", enabled ? "bg-success" : "bg-white/20")} />}
          {enabled ? "Aktiv" : "Inaktiv"}
          <Switch checked={enabled} disabled={pending} onCheckedChange={(v) => run(() => toggleModule({ key: moduleKey, enabled: v }))} />
        </label>
      </div>
    </div>
  );
}

// ───────────── Konfigurationszustand + Speichern ─────────────

export function useModuleConfig<T extends Record<string, unknown>>(key: ModuleKey, initial: T) {
  const [cfg, setCfg] = useState<T>(initial);
  const [dirty, setDirty] = useState(false);
  const { run, pending } = useAction();
  const set = (patch: Partial<T> | ((c: T) => T)) => {
    setCfg((c) => (typeof patch === "function" ? patch(c) : { ...c, ...patch }));
    setDirty(true);
  };
  const save = () => run(() => saveModuleConfig({ key, config: cfg }), { onSuccess: () => setDirty(false) });
  const pub = useAction();
  const publish = () => pub.run(() => publishModule({ key, config: dirty ? cfg : undefined }), { onSuccess: () => setDirty(false) });
  return { cfg, set, save, pending, dirty, publish, publishing: pub.pending, publishHint: PUBLISH_HINT[key] ?? PUBLISH_DEFAULT };
}

const PUBLISH_DEFAULT = "Speichert und schickt die Einstellungen sofort an den Bot.";
const PUBLISH_HINT: Partial<Record<ModuleKey, string>> = {
  music: "Speichert – der Musik-Bot übernimmt Kanal und Playlist innerhalb von 15 Sekunden.",
  captcha: "Speichert und postet bzw. aktualisiert die Verifizierungs-Nachricht im gewählten Kanal.",
  reviews: "Speichert und postet bzw. aktualisiert das Bewertungs-Panel im gewählten Kanal.",
  honeypot: "Speichert und postet den Warnhinweis im Fallen-Kanal (neu, falls er gelöscht wurde).",
  statsChannels: "Speichert und benennt die Statistik-Kanäle sofort neu.",
  customCommands: "Speichert und meldet die Slash-Befehle sofort neu bei Discord an.",
  ai: "Speichert und meldet /frage sofort neu bei Discord an.",
  suggestions: "Speichert und postet die Anleitung mit dem Knopf „Vorschlag einreichen“ als letzte Nachricht im Vorschlagskanal.",
};

export function SaveBar({ onSave, pending, dirty, onPublish, publishing = false, hint }: {
  onSave: () => void; pending: boolean; dirty: boolean; onPublish?: () => void; publishing?: boolean; hint?: string;
}) {
  const busy = pending || publishing;
  return (
    <div className="sticky bottom-4 z-10 mt-6 flex flex-wrap items-center justify-end gap-3 rounded-xl border bg-background/85 px-4 py-3 backdrop-blur sm:flex-nowrap">
      <div className="mr-auto min-w-0 flex-1 text-xs text-muted-foreground">
        <div>{dirty ? "Ungespeicherte Änderungen" : "Alle Änderungen gespeichert"}</div>
        {onPublish && hint ? <div className="hidden truncate sm:block" title={hint}>„Veröffentlichen“: {hint}</div> : null}
      </div>
      <Button className="shrink-0" variant={onPublish ? "outline" : "default"} onClick={onSave} disabled={busy || !dirty}>{pending ? <Loader2 className="animate-spin" /> : <Save />} Speichern</Button>
      {onPublish && (
        <Button className="shrink-0" onClick={onPublish} disabled={busy} title={hint}>{publishing ? <Loader2 className="animate-spin" /> : <Send />} {dirty ? "Speichern & veröffentlichen" : "Veröffentlichen"}</Button>
      )}
    </div>
  );
}

// ───────────── Felder ─────────────

const CHANNEL_KINDS: Record<string, string[]> = { text: ["text", "announcement"], voice: ["voice"], category: ["category"], any: ["text", "announcement", "voice", "forum"] };

function ChannelSelectInner({ value, onChange, channels, kind = "text", none = "— nicht gesetzt —", id }: {
  value: string | null; onChange: (v: string | null) => void; channels: Channel[]; kind?: "text" | "voice" | "category" | "any"; none?: string; id?: string;
}) {
  const opts = channels.filter((c) => CHANNEL_KINDS[kind].includes(c.type));
  if (!opts.length) {
    return <Input id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value.replace(/\D/g, "") || null)} inputMode="numeric" placeholder={kind === "category" ? "Kategorie-ID" : "Kanal-ID"} />;
  }
  const prefix = (t: string) => (t === "voice" ? "🔊 " : t === "category" ? "" : "# ");
  return (
    <NativeSelect id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{none}</option>
      {opts.map((c) => <option key={c.id} value={c.id}>{prefix(c.type)}{c.name}</option>)}
      {value && !opts.some((c) => c.id === value) && <option value={value}>{value} (unbekannt)</option>}
    </NativeSelect>
  );
}

function RoleSelectInner({ value, onChange, roles, none = "— keine —", id }: { value: string | null; onChange: (v: string | null) => void; roles: DRole[]; none?: string; id?: string }) {
  if (!roles.length) return <Input id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value.replace(/\D/g, "") || null)} inputMode="numeric" placeholder="Rollen-ID" />;
  return (
    <NativeSelect id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{none}</option>
      {roles.map((r) => <option key={r.id} value={r.id}>@{r.name}</option>)}
      {value && !roles.some((r) => r.id === value) && <option value={value}>{value} (unbekannt)</option>}
    </NativeSelect>
  );
}

function RoleMultiInner({ value, onChange, roles }: { value: string[]; onChange: (v: string[]) => void; roles: DRole[] }) {
  if (!roles.length) {
    return <Input value={value.join(", ")} onChange={(e) => onChange(e.target.value.split(/[\s,]+/).filter((x) => /^\d{17,20}$/.test(x)))} placeholder="Rollen-IDs, kommagetrennt" />;
  }
  return (
    <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
      {roles.map((r) => (
        <label key={r.id} className="flex items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-white/[0.03]">
          <input type="checkbox" checked={value.includes(r.id)} onChange={(e) => onChange(e.target.checked ? [...value, r.id] : value.filter((x) => x !== r.id))} className="accent-white" />
          <span className="size-2 rounded-full" style={{ background: r.color }} /> {r.name}
        </label>
      ))}
    </div>
  );
}

function ChannelMultiInner({ value, onChange, channels, kind = "text" }: { value: string[]; onChange: (v: string[]) => void; channels: Channel[]; kind?: "text" | "voice" | "any" }) {
  const opts = channels.filter((c) => CHANNEL_KINDS[kind].includes(c.type));
  if (!opts.length) {
    return <Input value={value.join(", ")} onChange={(e) => onChange(e.target.value.split(/[\s,]+/).filter((x) => /^\d{17,20}$/.test(x)))} placeholder="Kanal-IDs, kommagetrennt" />;
  }
  return (
    <div className="grid max-h-48 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
      {opts.map((c) => (
        <label key={c.id} className="flex items-center gap-2 rounded px-1 py-0.5 text-sm hover:bg-white/[0.03]">
          <input type="checkbox" checked={value.includes(c.id)} onChange={(e) => onChange(e.target.checked ? [...value, c.id] : value.filter((x) => x !== c.id))} className="accent-white" />
          {c.type === "voice" ? "🔊" : "#"} {c.name}
        </label>
      ))}
    </div>
  );
}

/** Lädt Kanäle und Rollen sofort neu vom Discord-Server – für neu angelegte Kanäle/Rollen. */
export function GuildRefreshButton({ label = false }: { label?: boolean }) {
  const { run, pending } = useAction();
  return (
    <Button type="button" variant={label ? "secondary" : "outline"} size={label ? "sm" : "icon"} className={label ? undefined : "shrink-0"} disabled={pending}
      title="Kanäle & Rollen neu laden" aria-label="Kanäle & Rollen neu laden" onClick={() => run(() => syncGuildNow({}))}>
      <RefreshCw className={cn(pending && "animate-spin")} />{label && " Kanäle & Rollen neu laden"}
    </Button>
  );
}

function WithRefresh({ children, stacked }: { children: React.ReactNode; stacked?: boolean }) {
  if (stacked) return <div className="space-y-1.5">{children}<div className="flex justify-end"><GuildRefreshButton label /></div></div>;
  return <div className="flex items-center gap-2"><div className="min-w-0 flex-1">{children}</div><GuildRefreshButton /></div>;
}

export function ChannelSelect(props: Parameters<typeof ChannelSelectInner>[0]) {
  return <WithRefresh><ChannelSelectInner {...props} /></WithRefresh>;
}
export function RoleSelect(props: Parameters<typeof RoleSelectInner>[0]) {
  return <WithRefresh><RoleSelectInner {...props} /></WithRefresh>;
}
export function RoleMulti(props: Parameters<typeof RoleMultiInner>[0]) {
  return <WithRefresh stacked><RoleMultiInner {...props} /></WithRefresh>;
}
export function ChannelMulti(props: Parameters<typeof ChannelMultiInner>[0]) {
  return <WithRefresh stacked><ChannelMultiInner {...props} /></WithRefresh>;
}

export function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2.5">
      <span className="min-w-0"><span className="block text-sm">{label}</span>{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

export function NumberField({ label, value, onChange, min, max, hint, suffix }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; hint?: string; suffix?: string }) {
  return (
    <FormRow label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <Input type="number" min={min} max={max} value={value} onChange={(e) => onChange(Math.max(min, Math.min(max, Number(e.target.value) || min)))} className="w-28" />
        {suffix && <span className="text-sm text-muted-foreground">{suffix}</span>}
      </div>
    </FormRow>
  );
}

export function TemplateField({ label, value, onChange, vars, rows = 3, max = 1800 }: { label: string; value: string; onChange: (v: string) => void; vars: string[]; rows?: number; max?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (v: string) => {
    const el = ref.current;
    if (!el) return onChange(value + `{${v}}`);
    const [a, b] = [el.selectionStart, el.selectionEnd];
    onChange(value.slice(0, a) + `{${v}}` + value.slice(b));
    requestAnimationFrame(() => { el.focus(); el.selectionStart = el.selectionEnd = a + v.length + 2; });
  };
  return (
    <FormRow label={label}>
      <Textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} rows={rows} maxLength={max} />
      <div className="flex flex-wrap gap-1 pt-1">
        {vars.map((v) => (
          <button key={v} type="button" onClick={() => insert(v)} className="rounded-md border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground hover:border-brand/50 hover:text-foreground">{`{${v}}`}</button>
        ))}
      </div>
    </FormRow>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <FormRow label={label}>
      <div className="flex items-center gap-2">
        <Input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-14 p-1" />
        <Input value={value} onChange={(e) => onChange(e.target.value)} className="w-28 font-mono" maxLength={7} />
      </div>
    </FormRow>
  );
}

// ───────────── Dateien (Bilder / Audio) ─────────────

export function AssetUpload({ kind, onUploaded, label }: { kind: "image" | "audio" | "music"; onUploaded?: (a: Asset) => void; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("kind", kind);
        const res = await fetch("/api/bot/assets", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) { toast.error(data.error ?? "Upload fehlgeschlagen"); continue; }
        toast.success(`„${data.name}“ hochgeladen`);
        onUploaded?.(data);
      }
      router.refresh();
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <>
      <input ref={input} type="file" hidden multiple={kind !== "image"} accept={kind !== "image" ? "audio/mpeg,audio/ogg,audio/wav" : "image/png,image/jpeg,image/webp,image/gif"} onChange={(e) => upload(e.target.files)} />
      <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : kind === "audio" ? <Upload /> : <ImagePlus />} {label ?? (kind === "audio" ? "Audio hochladen" : "Bild hochladen")}
      </Button>
    </>
  );
}

export function ImagePicker({ value, onChange, assets, label, noneLabel = "Kein Bild", noneImage, hint, fit = "cover" }: { value: string | null; onChange: (v: string | null) => void; assets: Asset[]; label: string; noneLabel?: string; noneImage?: string; hint?: string; fit?: "cover" | "contain" }) {
  const images = assets.filter((a) => a.kind === "image");
  return (
    <FormRow label={label} hint={hint}>
      <div className="flex flex-wrap items-start gap-2">
        <button type="button" onClick={() => onChange(null)} title={noneLabel} className={cn("relative grid h-20 w-32 place-items-center overflow-hidden rounded-lg border text-xs text-muted-foreground", !value && "border-brand ring-2 ring-brand/30")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- statisches Standardbild */}
          {noneImage ? <><img src={noneImage} alt="" className="size-full object-contain p-2" /><span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-[10px]">{noneLabel}</span></> : noneLabel}
        </button>
        {images.map((a) => (
          <button key={a.id} type="button" onClick={() => onChange(a.id)} title={a.name} className={cn("relative h-20 w-32 overflow-hidden rounded-lg border", value === a.id && "border-brand ring-2 ring-brand/30")}>
            {/* eslint-disable-next-line @next/next/no-img-element -- geschützte API-Route, kein next/image-Optimizer */}
            <img src={`/api/bot/assets/${a.id}`} alt={a.name} className={cn("size-full", fit === "contain" ? "object-contain p-1" : "object-cover")} />
          </button>
        ))}
        <div className="flex h-20 items-center"><AssetUpload kind="image" onUploaded={(a) => onChange(a.id)} /></div>
      </div>
    </FormRow>
  );
}

export function AssetDeleteButton({ asset }: { asset: Asset }) {
  const { run, pending } = useAction();
  return (
    <ConfirmButton title={`„${asset.name}“ endgültig löschen?`} description="Die Datei wird auch aus Panel, Begrüßung und Warteraum-Playlist entfernt." variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteAsset({ id: asset.id }))}>
      <Trash2 />
    </ConfirmButton>
  );
}

export function AudioIcon() {
  return <Music className="size-4 text-brand" />;
}

// ───────────── Listen-Editor ─────────────

export function ListSection<T extends { id: string }>({ title, description, items, onAdd, addLabel, render, onRemove, empty }: {
  title: string; description?: string; items: T[]; onAdd: () => void; addLabel: string; render: (item: T, i: number) => React.ReactNode; onRemove: (i: number) => void; empty: string;
}) {
  return (
    <Panel title={title} description={description} actions={<Button type="button" size="sm" variant="secondary" onClick={onAdd}><Plus /> {addLabel}</Button>}>
      {items.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="space-y-3">
          {items.map((it, i) => (
            <div key={it.id} className="relative rounded-xl border bg-white/[0.015] p-4">
              <Button type="button" size="icon-sm" variant="ghost" className="absolute top-2 right-2" aria-label="Entfernen" onClick={() => onRemove(i)}><Trash2 /></Button>
              {render(it, i)}
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

export function StatusNote({ tone = "neutral", children }: { tone?: "neutral" | "warning" | "success"; children: React.ReactNode }) {
  return <Pill tone={tone}>{children}</Pill>;
}
