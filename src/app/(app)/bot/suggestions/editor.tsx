"use client";

import { useMemo, useState } from "react";
import { t } from "@/lib/i18n";
import { Check, MessageSquareText, ThumbsDown, ThumbsUp, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Panel, Pill, type Tone } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import type { ModuleConfig } from "@/lib/bot/modules";
import { SUGGESTION_STATUS, SUGGESTION_STATUS_KEYS, approval, type SuggestionStatusKey } from "@/lib/suggestions";
import { ChannelSelect, NumberField, RoleMulti, SaveBar, StatusNote, ToggleRow, useModuleConfig, type Channel, type DRole } from "../ui";
import { decideSuggestion, deleteSuggestion } from "./actions";

type S = {
  id: string; number: number; title: string; content: string; authorTag: string; status: SuggestionStatusKey; staffNote: string | null;
  decidedByTag: string | null; createdAt: string; published: boolean; up: number; down: number;
};

const TONE: Record<SuggestionStatusKey, Tone> = { OPEN: "neutral", REVIEW: "warning", PLANNED: "brand", ACCEPTED: "success", REJECTED: "danger", DONE: "violet" };
const SORTS = { get new() { return t("Neueste"); }, get top() { return t("Meiste Zustimmung"); }, get votes() { return t("Meiste Stimmen"); } } as const;

export function SuggestionsEditor({ initial, suggestions, channels, roles, manageOnly = false }: { initial: ModuleConfig<"suggestions">; suggestions: S[]; channels: Channel[]; roles: DRole[]; manageOnly?: boolean }) {
  const { cfg, set, save, pending: savePending, dirty, publish, publishing, publishHint } = useModuleConfig<ModuleConfig<"suggestions">>("suggestions", initial);
  const { run, pending } = useAction();
  const [filter, setFilter] = useState<SuggestionStatusKey | "ALL">("ALL");
  const [sort, setSort] = useState<keyof typeof SORTS>("new");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<(S & { preset?: SuggestionStatusKey }) | null>(null);

  const counts = useMemo(() => Object.fromEntries(SUGGESTION_STATUS_KEYS.map((k) => [k, suggestions.filter((s) => s.status === k).length])) as Record<SuggestionStatusKey, number>, [suggestions]);
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const l = suggestions.filter((s) => (filter === "ALL" || s.status === filter) && (!term || `${s.number} ${s.title} ${s.content} ${s.authorTag}`.toLowerCase().includes(term)));
    if (sort === "top") l.sort((a, b) => (b.up - b.down) - (a.up - a.down) || b.up - a.up);
    if (sort === "votes") l.sort((a, b) => b.up + b.down - (a.up + a.down));
    return l;
  }, [suggestions, filter, sort, q]);

  return (
    <div className={manageOnly ? "grid gap-5" : "grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]"}>
      <Panel title={t("Vorschläge")} description={t("Ideen der Community – abgestimmt per 👍/👎 in Discord. Annehmen oder ablehnen geht hier oder direkt am Vorschlag in Discord.")}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setFilter("ALL")} className={`rounded-full border px-3 py-1 text-xs ${filter === "ALL" ? "border-white/40 text-foreground" : "text-muted-foreground"}`}>{t("Alle")} {suggestions.length}</button>
          {SUGGESTION_STATUS_KEYS.map((k) => (
            <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded-full border px-3 py-1 text-xs ${filter === k ? "border-white/40 text-foreground" : "text-muted-foreground"}`}>
              {SUGGESTION_STATUS[k].emoji} {SUGGESTION_STATUS[k].label} {counts[k]}
            </button>
          ))}
        </div>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Suchen nach Nummer, Titel, Text oder Person")} className="h-9" />
          <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} className="h-9 sm:w-48">
            {Object.entries(SORTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </NativeSelect>
        </div>
        {list.length === 0 ? (
          <EmptyState title={suggestions.length ? t("Keine Treffer") : t("Noch keine Vorschläge")} description={suggestions.length ? t("Filter oder Suche anpassen.") : t("Sobald jemand /vorschlag nutzt oder in den Vorschlagskanal schreibt, erscheint es hier.")} />
        ) : (
          <ul className="space-y-3">
            {list.map((s) => {
              const pct = approval(s.up, s.down);
              return (
                <li key={s.id} className="rounded-xl border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="nx-num text-xs text-muted-foreground">#{s.number}</span>
                      <span className="font-medium">{s.title}</span>
                      <Pill tone={TONE[s.status]}>{SUGGESTION_STATUS[s.status].emoji} {SUGGESTION_STATUS[s.status].label}</Pill>
                      {!s.published && <Pill tone="warning">{t("wartet auf Bot")}</Pill>}
                    </div>
                    <div className="flex items-center gap-3 text-sm tabular-nums">
                      <span className="flex items-center gap-1 text-success"><ThumbsUp className="size-4" /> {s.up}</span>
                      <span className="flex items-center gap-1 text-destructive"><ThumbsDown className="size-4" /> {s.down}</span>
                      {pct !== null && <span className="w-10 text-right text-muted-foreground">{pct} %</span>}
                    </div>
                  </div>
                  {pct !== null && <div className="mt-2 h-1 overflow-hidden rounded-full bg-destructive/40"><div className="h-full bg-success" style={{ width: `${pct}%` }} /></div>}
                  <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm text-muted-foreground">{s.content}</p>
                  {s.staffNote && <p className="mt-3 rounded-lg border-l-2 border-white/30 bg-white/[0.03] px-3 py-1.5 text-sm"><span className="text-muted-foreground">{t("Antwort")}{s.decidedByTag ? t(" von {0}", s.decidedByTag) : ""}:</span> {s.staffNote}</p>}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">{t("von")} {s.authorTag} · {fmtRelative(new Date(s.createdAt))}</span>
                    <div className="flex flex-wrap gap-1">
                      {s.status !== "ACCEPTED" && <Button size="sm" variant="outline" className="text-success" disabled={pending} onClick={() => setEdit({ ...s, preset: "ACCEPTED" })}><Check /> {t("Annehmen")}</Button>}
                      {s.status !== "REJECTED" && <Button size="sm" variant="outline" className="text-destructive" disabled={pending} onClick={() => setEdit({ ...s, preset: "REJECTED" })}><X /> {t("Ablehnen")}</Button>}
                      <Button size="sm" variant="secondary" disabled={pending} onClick={() => setEdit(s)}><MessageSquareText /> {t("Status & Antwort")}</Button>
                      <ConfirmButton title={t("Vorschlag #{0} löschen?", s.number)} description={t("Die Nachricht und der Diskussions-Thread in Discord werden ebenfalls gelöscht.")} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteSuggestion({ id: s.id }))}><Trash2 /></ConfirmButton>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {!manageOnly && <div className="space-y-5 xl:sticky xl:top-20 xl:self-start">
        <Panel title={t("Einstellungen")}>
          <div className="space-y-4">
            {!cfg.channelId && <StatusNote tone="warning">{t("Wähle einen Vorschlagskanal – erst dann gibt es /vorschlag in Discord.")}</StatusNote>}
            <FormRow label={t("Vorschlagskanal")}><ChannelSelect value={cfg.channelId} onChange={(v) => set({ channelId: v })} channels={channels} /></FormRow>
            <ToggleRow label={t("Nachrichten im Kanal automatisch umwandeln")} hint={t("Wer einfach in den Kanal schreibt, bekommt daraus einen Vorschlag (erste Zeile = Titel).")} checked={cfg.convertMessages} onChange={(v) => set({ convertMessages: v })} />
            <ToggleRow label={t("Diskussions-Thread je Vorschlag")} checked={cfg.createThread} onChange={(v) => set({ createThread: v })} />
            <ToggleRow label={t("Ersteller per DM über Entscheidungen informieren")} checked={cfg.dmAuthor} onChange={(v) => set({ dmAuthor: v })} />
            <NumberField label={t("Wartezeit zwischen zwei Vorschlägen")} value={cfg.cooldownMin} onChange={(v) => set({ cooldownMin: v })} min={0} max={1440} suffix={t("Min.")} hint={t("0 = keine Wartezeit")} />
            <NumberField label={t("Mindestlänge der Beschreibung")} value={cfg.minLength} onChange={(v) => set({ minLength: v })} min={0} max={500} suffix={t("Zeichen")} />
            <FormRow label={t("Wer darf in Discord entscheiden?")} hint={t("Zusätzlich alle mit Bot- oder Moderationsrechten im Dashboard und Server-Admins")}><RoleMulti value={cfg.managerRoleIds} onChange={(v) => set({ managerRoleIds: v })} roles={roles} /></FormRow>
          </div>
        </Panel>
        <Panel title={t("Anleitung im Kanal")} description={t("Steht immer als letzte Nachricht im Vorschlagskanal – mit dem Knopf zum Einreichen.")}>
          <div className="space-y-4">
            <FormRow label={t("Überschrift")}><Input value={cfg.guideTitle} onChange={(e) => set({ guideTitle: e.target.value })} maxLength={100} /></FormRow>
            <FormRow label={t("Anleitung")} hint={t("Discord-Formatierung möglich, z. B. **fett**")}><Textarea value={cfg.guideText} onChange={(e) => set({ guideText: e.target.value })} rows={9} maxLength={1500} /></FormRow>
            <FormRow label={t("Beschriftung des Knopfs")}><Input value={cfg.guideButton} onChange={(e) => set({ guideButton: e.target.value })} maxLength={80} /></FormRow>
            <ToggleRow label={t("Anleitung immer unten halten")} hint={t("Nach jedem neuen Vorschlag rückt die Anleitung ans Kanalende.")} checked={cfg.keepGuideAtBottom} onChange={(v) => set({ keepGuideAtBottom: v })} />
          </div>
        </Panel>
        <Panel title={t("Formular")} description={t("Das Fenster, das sich nach dem Klick auf den Knopf (oder /vorschlag) öffnet. Discord erlaubt höchstens 45 Zeichen für Überschrift und Feldnamen.")}>
          <div className="space-y-4">
            <FormRow label={t("Überschrift des Formulars")}><Input value={cfg.formTitle} onChange={(e) => set({ formTitle: e.target.value })} maxLength={45} /></FormRow>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormRow label={t("Feld 1 – Name")}><Input value={cfg.titleLabel} onChange={(e) => set({ titleLabel: e.target.value })} maxLength={45} /></FormRow>
              <FormRow label={t("Feld 1 – Beispieltext")}><Input value={cfg.titlePlaceholder} onChange={(e) => set({ titlePlaceholder: e.target.value })} maxLength={100} /></FormRow>
              <FormRow label={t("Feld 2 – Name")}><Input value={cfg.contentLabel} onChange={(e) => set({ contentLabel: e.target.value })} maxLength={45} /></FormRow>
              <FormRow label={t("Feld 2 – Beispieltext")}><Input value={cfg.contentPlaceholder} onChange={(e) => set({ contentPlaceholder: e.target.value })} maxLength={100} /></FormRow>
            </div>
            <ToggleRow label={t("Ersteller dürfen ihren Vorschlag bearbeiten")} hint={t("Knopf „✏️ Bearbeiten“ am Vorschlag – nur bis das Team entschieden hat.")} checked={cfg.allowAuthorEdit} onChange={(v) => set({ allowAuthorEdit: v })} />
          </div>
        </Panel>
        <SaveBar onSave={save} pending={savePending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
      </div>}

      <FormDialog
        key={edit ? `${edit.id}-${edit.preset ?? ""}` : "none"} open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit ? t("Vorschlag #{0}: {1}", edit.number, edit.title) : ""} pending={pending}
        onSubmit={(fd) => edit && run(() => decideSuggestion({ id: edit.id, status: fd.get("status") as SuggestionStatusKey, note: String(fd.get("note") ?? ""), notify: fd.get("notify") === "on" }), { onSuccess: () => setEdit(null) })}
      >
        <FormRow label="Status" htmlFor="status">
          <NativeSelect id="status" name="status" defaultValue={edit?.preset ?? edit?.status}>
            {SUGGESTION_STATUS_KEYS.map((k) => <option key={k} value={k}>{SUGGESTION_STATUS[k].emoji} {SUGGESTION_STATUS[k].label} – {SUGGESTION_STATUS[k].text}</option>)}
          </NativeSelect>
        </FormRow>
        <FormRow label={t("Antwort an die Community (optional)")} htmlFor="note" hint={t("Erscheint im Vorschlag, im Diskussions-Thread und in der DM an den Ersteller.")}>
          <Textarea id="note" name="note" defaultValue={edit?.staffNote ?? ""} maxLength={1000} rows={4} placeholder={t("z. B. Danke! Wir setzen das mit dem nächsten Update um.")} />
        </FormRow>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="notify" defaultChecked className="accent-white" /> {t("Thread und Ersteller benachrichtigen")}</label>
      </FormDialog>
    </div>
  );
}
