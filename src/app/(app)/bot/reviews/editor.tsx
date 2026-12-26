"use client";

import { useMemo, useState } from "react";
import { t } from "@/lib/i18n";
import { EyeOff, MessageSquareReply, Send, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ConfirmButton, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import type { ModuleConfig } from "@/lib/bot/modules";
import { RATING_LABEL, fmtAvg, reviewSummary } from "@/lib/reviews";
import { ChannelSelect, NumberField, RoleMulti, SaveBar, StatusNote, ToggleRow, useModuleConfig, type Channel, type DRole } from "../ui";
import { deleteReview, publishReviewPanel, updateReview } from "./actions";

type R = {
  id: string; number: number; userTag: string; avatarUrl: string | null; rating: number; comment: string; hidden: boolean;
  staffReply: string | null; published: boolean; createdAt: string; updatedAt: string;
};
const SORTS = { get new() { return t("Neueste"); }, get best() { return t("Beste zuerst"); }, get worst() { return t("Schlechteste zuerst"); } } as const;

function Stars({ value, className = "size-4" }: { value: number; className?: string }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={t("{0} von 5 Sternen", value)}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`${className} ${n <= Math.round(value) ? "fill-warning text-warning" : "text-muted-foreground/40"}`} />)}
    </span>
  );
}

export function ReviewsEditor({ initial, reviews, channels, roles, enabled, panelPosted, manageOnly = false }: {
  initial: ModuleConfig<"reviews">; reviews: R[]; channels: Channel[]; roles: DRole[]; enabled: boolean; panelPosted: boolean; manageOnly?: boolean;
}) {
  const { cfg, set, save, pending: savePending, dirty, publish, publishing, publishHint } = useModuleConfig<ModuleConfig<"reviews">>("reviews", initial);
  const { run, pending } = useAction();
  const [filter, setFilter] = useState<number | "ALL" | "HIDDEN">("ALL");
  const [sort, setSort] = useState<keyof typeof SORTS>("new");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<R | null>(null);

  const visible = reviews.filter((r) => !r.hidden);
  const sum = useMemo(() => reviewSummary(visible.map((r) => r.rating)), [visible]);
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const l = reviews.filter((r) => (filter === "ALL" ? true : filter === "HIDDEN" ? r.hidden : r.rating === filter && !r.hidden) && (!term || `${r.number} ${r.userTag} ${r.comment}`.toLowerCase().includes(term)));
    if (sort === "best") l.sort((a, b) => b.rating - a.rating);
    if (sort === "worst") l.sort((a, b) => a.rating - b.rating);
    return l;
  }, [reviews, filter, sort, q]);

  return (
    <div className={manageOnly ? "grid gap-5" : "grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]"}>
      <div className="min-w-0 space-y-5">
        <Panel title={t("Gesamtbewertung")} description={t("Ausgeblendete Bewertungen zählen nicht mit.")}>
          <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
            <div className="text-center sm:pr-6">
              <div className="text-5xl font-semibold tabular-nums">{fmtAvg(sum.avg)}</div>
              <div className="mt-2"><Stars value={sum.avg ?? 0} className="size-5" /></div>
              <div className="mt-1 text-sm text-muted-foreground">{sum.count} {sum.count === 1 ? t("Bewertung") : t("Bewertungen")}</div>
            </div>
            <ul className="space-y-1.5">
              {sum.dist.map((d) => {
                const pct = sum.count ? Math.round((d.count / sum.count) * 100) : 0;
                return (
                  <li key={d.stars}>
                    <button type="button" onClick={() => setFilter(filter === d.stars ? "ALL" : d.stars)} className="flex w-full items-center gap-3 text-sm">
                      <span className="w-12 shrink-0 text-left tabular-nums">{d.stars} ★</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-warning" style={{ width: `${pct}%` }} /></span>
                      <span className="w-14 shrink-0 text-right tabular-nums text-muted-foreground">{d.count} · {pct} %</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </Panel>

        <Panel title={t("Bewertungen")} description={t("Was die Community über deinen Server schreibt.")}>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {(["ALL", 5, 4, 3, 2, 1, "HIDDEN"] as const).map((k) => (
              <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded-full border px-3 py-1 text-xs ${filter === k ? "border-white/40 text-foreground" : "text-muted-foreground"}`}>
                {k === "ALL" ? t("Alle {0}", reviews.length) : k === "HIDDEN" ? t("Ausgeblendet {0}", reviews.filter((r) => r.hidden).length) : `${k} ★ ${visible.filter((r) => r.rating === k).length}`}
              </button>
            ))}
          </div>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Suchen nach Nummer, Person oder Text")} className="h-9" />
            <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} className="h-9 sm:w-48">
              {Object.entries(SORTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </NativeSelect>
          </div>
          {list.length === 0 ? (
            <EmptyState title={reviews.length ? t("Keine Treffer") : t("Noch keine Bewertungen")} description={reviews.length ? t("Filter oder Suche anpassen.") : t("Sobald jemand im Bewertungskanal auf die Sterne klickt, erscheint die Bewertung hier.")} />
          ) : (
            <ul className="space-y-3">
              {list.map((r) => (
                <li key={r.id} className={`rounded-xl border p-4 ${r.hidden ? "opacity-60" : ""}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element -- Discord-Avatar */}
                      {r.avatarUrl && <img src={r.avatarUrl} alt="" className="size-7 rounded-full" />}
                      <span className="truncate font-medium">{r.userTag}</span>
                      <Stars value={r.rating} />
                      <span className="text-xs text-muted-foreground">{RATING_LABEL[r.rating]}</span>
                      {r.hidden && <Pill tone="warning">{t("ausgeblendet")}</Pill>}
                      {!r.hidden && !r.published && <Pill tone="warning">{t("wartet auf Bot")}</Pill>}
                    </div>
                    <span className="text-xs text-muted-foreground">#{r.number} · {fmtRelative(new Date(r.updatedAt))}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{r.comment}</p>
                  {r.staffReply && <p className="mt-2 rounded-lg border-l-2 border-white/30 bg-white/5 px-3 py-2 text-sm"><b className="text-xs text-muted-foreground">{t("Antwort des Teams")}</b><br />{r.staffReply}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEdit(r)}><MessageSquareReply /> {t("Antworten / Ausblenden")}</Button>
                    <ConfirmButton title={t("Bewertung #{0} löschen?", r.number)} description={t("Die Nachricht in Discord wird entfernt. Die Person kann danach neu bewerten.")} variant="ghost" size="sm" pending={pending} onConfirm={() => run(() => deleteReview({ id: r.id }))}>
                      <Trash2 /> {t("Löschen")}
                    </ConfirmButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {!manageOnly && <div className="space-y-5 xl:sticky xl:top-20 xl:self-start">
        <Panel title={t("Einstellungen")}>
          <div className="space-y-4">
            <FormRow label={t("Bewertungskanal")} hint={t("Am besten ein Kanal, in dem Mitglieder nicht selbst schreiben dürfen – bewertet wird über die Sterne-Buttons.")}>
              <ChannelSelect value={cfg.channelId} onChange={(v) => set({ channelId: v })} channels={channels} />
            </FormRow>
            <FormRow label={t("Überschrift")}><Input value={cfg.panelTitle} onChange={(e) => set({ panelTitle: e.target.value })} maxLength={100} /></FormRow>
            <FormRow label={t("Text im Panel")}><Textarea value={cfg.panelText} onChange={(e) => set({ panelText: e.target.value })} rows={4} maxLength={1000} /></FormRow>
            <NumberField label={t("Mindestlänge des Kommentars")} value={cfg.minLength} onChange={(v) => set({ minLength: v })} min={0} max={500} suffix={t("Zeichen")} />
            <ToggleRow label={t("Bewertung änderbar")} hint={t("Erneut auf die Sterne klicken ändert die eigene Bewertung (eine pro Person).")} checked={cfg.allowEdit} onChange={(v) => set({ allowEdit: v })} />
            <ToggleRow label={t("Panel immer unten halten")} hint={t("Nach jeder neuen Bewertung rückt das Panel ans Kanalende.")} checked={cfg.keepPanelAtBottom} onChange={(v) => set({ keepPanelAtBottom: v })} />
            <FormRow label={t("Rollen, die nicht bewerten dürfen")} hint={t("z. B. das Team")}><RoleMulti value={cfg.blockedRoleIds} onChange={(v) => set({ blockedRoleIds: v })} roles={roles} /></FormRow>
            <SaveBar onSave={save} pending={savePending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
          </div>
        </Panel>
        <Panel title="Panel in Discord">
          {!enabled && <StatusNote tone="warning">{t("Modul oben rechts aktivieren, damit die Sterne-Buttons funktionieren.")}</StatusNote>}
          <p className="my-3 text-sm text-muted-foreground">{panelPosted ? t("Das Panel ist gepostet. Durchschnitt und Verteilung aktualisiert der Bot automatisch.") : t("Noch nicht gepostet.")}</p>
          <Button disabled={pending || dirty} onClick={() => run(() => publishReviewPanel({}))}><Send /> {panelPosted ? t("Panel neu posten") : t("Panel posten")}</Button>
          {dirty && <p className="mt-2 text-xs text-muted-foreground">{t("Erst die Einstellungen speichern.")}</p>}
        </Panel>
      </div>}

      <ReviewDialog r={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function ReviewDialog({ r, onClose }: { r: R | null; onClose: () => void }) {
  const { run, pending } = useAction();
  return (
    <FormDialog
      key={r?.id} open={!!r} onOpenChange={(o) => !o && onClose()} title={r ? t("Bewertung #{0} von {1}", r.number, r.userTag) : ""} pending={pending}
      onSubmit={(fd) => run(() => updateReview({ id: r!.id, staffReply: String(fd.get("staffReply") ?? ""), hidden: fd.get("hidden") === "on" }), { onSuccess: onClose })}
    >
      {r && (
        <>
          <FormRow label={t("Antwort des Teams (öffentlich unter der Bewertung)")}><Textarea name="staffReply" defaultValue={r.staffReply ?? ""} rows={4} maxLength={1000} /></FormRow>
          <label className="flex items-center gap-3 text-sm">
            <Switch name="hidden" defaultChecked={r.hidden} /> <EyeOff className="size-4 shrink-0" /> {t("Ausblenden – Nachricht in Discord entfernen, zählt nicht im Durchschnitt")}
          </label>
        </>
      )}
    </FormDialog>
  );
}
