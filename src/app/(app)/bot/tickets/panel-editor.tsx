"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { ArrowDown, ArrowUp, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormDialog, FormRow } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { Panel, Pill } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import { loadIndicator } from "@/lib/bot/ticket-panel";
import { fillTemplate } from "@/lib/bot/modules";
import { deleteTicketCategory, moveTicketCategory, saveTicketCategory } from "../../discord/actions";
import { savePanelDesign } from "../actions";
import { ChannelSelect, ColorField, ImagePicker, NumberField, RoleMulti, ToggleRow, type Asset, type Channel, type DRole } from "../ui";
import { DiscordMarkdown } from "../preview";
import { WeekHoursEditor } from "../hours-editor";
import type { EscalationLevel } from "@/lib/ticket-escalation";
import { OUTSIDE_MODES, nextOpening, scheduleLines, isSupportOpen, type OutsideMode, type SupportDay } from "@/lib/support-hours";

type PanelState = {
  panelChannelId: string | null; panelTitle: string; panelDescription: string; panelColor: string; panelRules: string; panelSignature: string;
  panelShowLoad: boolean; panelLoadText: string; panelShowLogo: boolean; panelBannerAssetId: string | null; panelLogoAssetId: string | null;
  supportHoursEnabled: boolean; supportHours: SupportDay[]; supportOutsideMode: OutsideMode; supportOutsideText: string;
  ticketCreatorCanClose: boolean; ticketAutoArchiveMinutes: number;
  ticketEscalation: EscalationLevel[];
};
type Cat = {
  id: string; key: string; label: string; description: string | null; emoji: string | null; discordCategoryId: string | null; supportRoleIds: string[];
  active: boolean; count: number; panelText: string | null; maxOpen: number; blockWhenFull: boolean; open: number;
};

export function TicketPanelEditor({ panel, categories, channels, roles, assets, published, panelUpdatedAt, serverName }: {
  panel: PanelState; categories: Cat[]; channels: Channel[]; roles: DRole[]; assets: Asset[]; published: boolean; panelUpdatedAt: string | null; serverName: string;
}) {
  const { run, pending } = useAction();
  const [p, setP] = useState(panel);
  const [edit, setEdit] = useState<Cat | "new" | null>(null);
  const set = (patch: Partial<PanelState>) => setP((c) => ({ ...c, ...patch }));
  const save = (publish: boolean) => run(() => savePanelDesign({ ...p, panelChannelId: p.panelChannelId ?? undefined, publish }));
  const cur = edit && edit !== "new" ? edit : null;
  const active = categories.filter((c) => c.active);

  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_460px]">
      <div className="space-y-5">
        <Panel
          title={t("Veröffentlichung")}
          description={published ? t("Veröffentlicht{0} – die Auslastung aktualisiert der Bot automatisch.", panelUpdatedAt ? t(" · zuletzt aktualisiert {0}", fmtRelative(new Date(panelUpdatedAt))) : "") : t("Noch nicht in Discord veröffentlicht.")}
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <FormRow label={t("Kanal für das Panel")}><ChannelSelect value={p.panelChannelId} onChange={(v) => set({ panelChannelId: v })} channels={channels} /></FormRow>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={pending} onClick={() => save(false)}>{t("Speichern")}</Button>
              <Button disabled={pending} onClick={() => save(true)}><Send /> {published ? t("In Discord aktualisieren") : t("In Discord veröffentlichen")}</Button>
            </div>
          </div>
        </Panel>

        <Panel title={t("Kopfbereich")}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <FormRow label={t("Überschrift")}><Input value={p.panelTitle} onChange={(e) => set({ panelTitle: e.target.value })} maxLength={100} /></FormRow>
              <ColorField label={t("Akzentfarbe")} value={p.panelColor} onChange={(v) => set({ panelColor: v })} />
            </div>
            <FormRow label={t("Einleitung")} hint={t("{server} wird durch den Servernamen ersetzt. **fett**, *kursiv* und Zeilenumbrüche werden in Discord dargestellt.")}>
              <Textarea value={p.panelDescription} onChange={(e) => set({ panelDescription: e.target.value })} rows={3} maxLength={600} />
            </FormRow>
            <ToggleRow label={t("Logo oben rechts anzeigen")} hint={t("Vorschaubild rechts neben der Überschrift")} checked={p.panelShowLogo} onChange={(v) => set({ panelShowLogo: v })} />
            {p.panelShowLogo && (
              <ImagePicker label="Logo" hint={t("Quadratisch, z. B. 512 × 512 px (PNG mit transparentem Hintergrund). Ohne Auswahl wird das QwickDesk-Logo verwendet.")} value={p.panelLogoAssetId} onChange={(v) => set({ panelLogoAssetId: v })} assets={assets} noneLabel={t("Standard-Logo")} noneImage="/brand/qwickdesk-logo.png" fit="contain" />
            )}
          </div>
        </Panel>

        <Panel
          title={t("Kategorien")}
          description={t("Erscheinen nummeriert im Panel und im Auswahlmenü (max. 25). Reihenfolge per Pfeil ändern.")}
          actions={<Button size="sm" variant="secondary" onClick={() => setEdit("new")}><Plus /> {t("Kategorie")}</Button>}
        >
          <ul className="divide-y">
            {categories.map((c, i) => {
              const l = c.maxOpen > 0 ? loadIndicator(c.open, c.maxOpen) : null;
              return (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {c.emoji} {c.label} {!c.active && <Pill>{t("inaktiv")}</Pill>}
                      {l && <Pill tone={l.pct >= 80 ? "warning" : "success"}>{c.open}/{c.maxOpen} {t("offen")}</Pill>}
                      {c.blockWhenFull && <Pill>{t("sperrt bei Vollauslastung")}</Pill>}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{c.description ?? c.key} · {c.count} {t("Tickets gesamt")}{c.supportRoleIds.length ? t(" · {0} Zusatzrollen", c.supportRoleIds.length) : ""}</div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button size="icon-sm" variant="ghost" aria-label={t("Nach oben")} disabled={pending || i === 0} onClick={() => run(() => moveTicketCategory({ id: c.id, dir: "up" }))}><ArrowUp /></Button>
                    <Button size="icon-sm" variant="ghost" aria-label={t("Nach unten")} disabled={pending || i === categories.length - 1} onClick={() => run(() => moveTicketCategory({ id: c.id, dir: "down" }))}><ArrowDown /></Button>
                    <Button size="icon-sm" variant="ghost" aria-label={t("Bearbeiten")} onClick={() => setEdit(c)}><Pencil /></Button>
                    {c.count === 0 && <ConfirmButton title={t("Kategorie „{0}“ löschen?", c.label)} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteTicketCategory({ id: c.id }))}><Trash2 /></ConfirmButton>}
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title={t("Hinweise & Signatur")}>
          <div className="space-y-4">
            <FormRow label={t("„Bitte beachte“ – ein Hinweis pro Zeile")}><Textarea value={p.panelRules} onChange={(e) => set({ panelRules: e.target.value })} rows={4} maxLength={1200} /></FormRow>
            <FormRow label={t("Signatur")} hint={t("z. B. — Das **Team von Mein Server** 🚀 (leer = keine)")}><Input value={p.panelSignature} onChange={(e) => set({ panelSignature: e.target.value })} maxLength={200} /></FormRow>
          </div>
        </Panel>

        <SupportHoursPanel p={p} set={set} />
        <TicketBehaviorPanel p={p} set={set} />
        <EscalationPanel levels={p.ticketEscalation} roles={roles} onChange={(v) => set({ ticketEscalation: v })} />

        <Panel title={t("Ticket-Auslastung")}>
          <div className="space-y-4">
            <ToggleRow label={t("Auslastung anzeigen")} hint={t("Zeigt für jede Kategorie mit Kapazität offene Tickets, Ampel und Balken – live aktualisiert.")} checked={p.panelShowLoad} onChange={(v) => set({ panelShowLoad: v })} />
            <FormRow label={t("Text über der Auslastung")}><Textarea value={p.panelLoadText} onChange={(e) => set({ panelLoadText: e.target.value })} rows={2} maxLength={400} /></FormRow>
            <p className="text-xs text-muted-foreground">{t("Die Kapazität legst du je Kategorie fest (0 = nicht anzeigen). Ampel: 🟢 unter 50 % · 🟡 ab 50 % · 🟠 ab 80 % · 🔴 voll.")}</p>
          </div>
        </Panel>

        <Panel title="Banner">
          <ImagePicker label={t("Bild unten im Panel (empfohlen 1200 × 400 px)")} value={p.panelBannerAssetId} onChange={(v) => set({ panelBannerAssetId: v })} assets={assets} />
        </Panel>
      </div>

      <div className="2xl:sticky 2xl:top-20 2xl:self-start">
        <Panel title={t("Vorschau")} description={t("So erscheint das Panel in Discord")}>
          <PanelPreview p={p} categories={active} serverName={serverName} bannerUrl={p.panelBannerAssetId ? `/api/bot/assets/${p.panelBannerAssetId}` : null} />
        </Panel>
      </div>

      <FormDialog
        key={cur?.id ?? "new"} open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={cur ? t("Kategorie bearbeiten") : t("Neue Kategorie")} pending={pending} wide
        onSubmit={(fd) => {
          const o = formObject(fd) as Record<string, unknown>;
          o.active = fd.get("active") === "on" ? "true" : "";
          o.blockWhenFull = fd.get("blockWhenFull") === "on" ? "true" : "";
          o.supportRoleIds = (o.supportRoleIds as string | undefined) ?? "";
          run(() => saveTicketCategory({ ...o, id: cur?.id } as never), { onSuccess: () => setEdit(null) });
        }}
      >
        <CategoryFields cur={cur} channels={channels} roles={roles} />
      </FormDialog>
    </div>
  );
}

function CategoryFields({ cur, channels, roles }: { cur: Cat | null; channels: Channel[]; roles: DRole[] }) {
  const [discordCategoryId, setDcat] = useState(cur?.discordCategoryId ?? null);
  const [supportRoleIds, setRoles] = useState(cur?.supportRoleIds ?? []);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[80px_1fr_1fr]">
        <FormRow label="Emoji" htmlFor="emoji"><Input id="emoji" name="emoji" defaultValue={cur?.emoji ?? ""} maxLength={40} placeholder="🎫" /></FormRow>
        <FormRow label={t("Bezeichnung")} htmlFor="label"><Input id="label" name="label" defaultValue={cur?.label} required maxLength={80} /></FormRow>
        <FormRow label={t("Schlüssel")} htmlFor="key"><Input id="key" name="key" defaultValue={cur?.key} required pattern="[a-z0-9-]{2,32}" /></FormRow>
      </div>
      <FormRow label={t("Kurzbeschreibung im Auswahlmenü (max. 100 Zeichen)")} htmlFor="description"><Input id="description" name="description" defaultValue={cur?.description ?? ""} maxLength={100} /></FormRow>
      <FormRow label={t("Text im Panel (mehrzeilig, max. 400 Zeichen)")} htmlFor="panelText" hint={t("Leer = Kurzbeschreibung wird verwendet")}>
        <Textarea id="panelText" name="panelText" defaultValue={cur?.panelText ?? ""} rows={3} maxLength={400} />
      </FormRow>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormRow label={t("Kapazität für die Auslastung")} htmlFor="maxOpen" hint={t("Gleichzeitig offene Tickets (0 = nicht anzeigen)")}><Input id="maxOpen" name="maxOpen" type="number" min={0} max={500} defaultValue={cur?.maxOpen ?? 0} /></FormRow>
        <label className="flex items-center gap-3 self-end rounded-lg border px-3 py-2.5 text-sm"><Switch name="blockWhenFull" defaultChecked={cur?.blockWhenFull ?? false} /> {t("Bei Vollauslastung keine neuen Tickets")}</label>
      </div>
      <FormRow label={t("Eigene Discord-Kategorie für Ticketkanäle (optional)")}>
        <ChannelSelect value={discordCategoryId} onChange={setDcat} channels={channels} kind="category" none={t("— Standard aus Kanäle & Rollen —")} />
        <input type="hidden" name="discordCategoryId" value={discordCategoryId ?? ""} />
      </FormRow>
      <FormRow label={t("Zusätzliche Rollen mit Zugriff")}>
        <RoleMulti value={supportRoleIds} onChange={setRoles} roles={roles} />
        <input type="hidden" name="supportRoleIds" value={supportRoleIds.join(",")} />
      </FormRow>
      <label className="flex items-center gap-3 text-sm"><Switch name="active" defaultChecked={cur?.active ?? true} /> {t("Im Panel anzeigen")}</label>
    </>
  );
}

function PanelPreview({ p, categories, serverName, bannerUrl }: { p: PanelState; categories: Cat[]; serverName: string; bannerUrl: string | null }) {
  const vars = { server: serverName };
  const rules = p.panelRules.split("\n").map((l) => l.trim()).filter(Boolean);
  const withCap = categories.filter((c) => c.maxOpen > 0);
  return (
    <div className="rounded-lg bg-[#313338] p-3 text-[15px] leading-[1.375] text-[#dbdee1]">
      <div className="flex overflow-hidden rounded-lg bg-[#2b2d31]">
        <div className="w-1 shrink-0" style={{ background: p.panelColor }} />
        <div className="min-w-0 flex-1 space-y-3 p-4">
          <div className="flex gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[22px] font-bold text-white">{p.panelTitle}</div>
              <DiscordMarkdown text={fillTemplate(p.panelDescription, vars)} />
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- statisches Logo */}
            {p.panelShowLogo && <img src={p.panelLogoAssetId ? `/api/bot/assets/${p.panelLogoAssetId}` : "/brand/qwickdesk-logo.png"} alt="" className="size-[72px] shrink-0 rounded-md object-contain" />}
          </div>
          <hr className="border-white/10" />
          {categories.map((c, i) => (
            <div key={c.id}>
              <div className="font-bold text-white">{c.emoji} {i + 1} | {c.label.toUpperCase()}</div>
              <DiscordMarkdown text={c.panelText || c.description || ""} />
              {i < categories.length - 1 && <hr className="mt-3 border-white/10" />}
            </div>
          ))}
          {p.supportHoursEnabled && <HoursPreview p={p} />}
          {(rules.length > 0 || p.panelSignature) && (
            <>
              <hr className="border-white/10" />
              {rules.length > 0 && (
                <div>
                  <div className="font-bold text-white">{t("⚠️ Bitte beachte:")}</div>
                  <div className="mt-1 border-l-4 border-[#4e5058] pl-3">{rules.map((r, i) => <div key={i}>{r}</div>)}</div>
                </div>
              )}
              {p.panelSignature && <DiscordMarkdown text={fillTemplate(p.panelSignature, vars)} />}
            </>
          )}
          {p.panelShowLoad && withCap.length > 0 && (
            <>
              <hr className="border-white/10" />
              <div className="font-bold text-white">{t("📊 Ticket-Auslastung")}</div>
              <DiscordMarkdown text={p.panelLoadText} />
              <div className="space-y-0.5">
                {withCap.map((c) => {
                  const l = loadIndicator(c.open, c.maxOpen);
                  return (
                    <div key={c.id} className="text-sm">
                      {l.icon} <b className="text-white">{c.label.toUpperCase()}</b> · {l.label} <code className="rounded bg-[#1e1f22] px-1 text-[13px]">{c.open}/{c.maxOpen}</code> <span className="tracking-tighter">{l.bar}</span> {l.pct} %
                    </div>
                  );
                })}
              </div>
            </>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element -- geschützte API-Route */}
          {bannerUrl && <img src={bannerUrl} alt="" className="w-full rounded-lg" />}
          <div className="flex items-center justify-between rounded-md bg-[#1e1f22] px-3 py-2 text-sm text-[#949ba4]">{t("🎫 Wähle eine Kategorie, um ein Ticket zu eröffnen …")} <span>▾</span></div>
        </div>
      </div>
    </div>
  );
}

function SupportHoursPanel({ p, set }: { p: PanelState; set: (patch: Partial<PanelState>) => void }) {
  return (
    <Panel title={t("Supportzeiten")} description={t("Wann das Team im Support erreichbar ist – erscheint im Panel und beim Eröffnen eines Tickets. Zeiten in deutscher Zeit (Europe/Berlin).")}>
      <div className="space-y-4">
        <ToggleRow label={t("Supportzeiten verwenden")} hint={t("Zeigt die Zeiten und den Status „Jetzt erreichbar“ im Panel. Der Bot schaltet den Status automatisch um.")} checked={p.supportHoursEnabled} onChange={(v) => set({ supportHoursEnabled: v })} />
        {p.supportHoursEnabled && (
          <>
            <WeekHoursEditor days={p.supportHours} onChange={(supportHours) => set({ supportHours })} />
            <FormRow label={t("Außerhalb der Supportzeiten")}>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(OUTSIDE_MODES) as OutsideMode[]).map((m) => (
                  <Button key={m} type="button" size="sm" variant={p.supportOutsideMode === m ? "default" : "outline"} onClick={() => set({ supportOutsideMode: m })}>{OUTSIDE_MODES[m]}</Button>
                ))}
              </div>
            </FormRow>
            <FormRow label={t("Hinweis außerhalb der Supportzeiten")} hint={t("Bekommt, wer außerhalb der Zeiten ein Ticket öffnen will – die nächste Öffnungszeit wird automatisch ergänzt.")}>
              <Textarea value={p.supportOutsideText} onChange={(e) => set({ supportOutsideText: e.target.value })} rows={2} maxLength={400} />
            </FormRow>
          </>
        )}
      </div>
    </Panel>
  );
}

function HoursPreview({ p }: { p: PanelState }) {
  const open = isSupportOpen(p.supportHours);
  const next = open ? null : nextOpening(p.supportHours);
  return (
    <>
      <hr className="border-white/10" />
      <div>
        <div className="font-bold text-white">{t("🕒 Supportzeiten")}</div>
        <div className="mt-1">{open ? "🟢 " : "🔴 "}<b className="text-white">{open ? t("Jetzt erreichbar") : t("Gerade nicht erreichbar")}</b>{next ? t(" · wieder {0}", next) : ""}</div>
        <div className="mt-1 border-l-4 border-[#4e5058] pl-3">{scheduleLines(p.supportHours).map((l) => <div key={l}>{l}</div>)}</div>
        {!open && p.supportOutsideMode === "block" && <div className="mt-1 text-xs text-[#949ba4]">{t("Außerhalb der Supportzeiten können keine neuen Tickets eröffnet werden.")}</div>}
        <div className="text-xs text-[#949ba4]">{t("Zeiten in deutscher Zeit (Europe/Berlin)")}</div>
      </div>
    </>
  );
}

function TicketBehaviorPanel({ p, set }: { p: PanelState; set: (patch: Partial<PanelState>) => void }) {
  const auto = p.ticketAutoArchiveMinutes > 0;
  return (
    <Panel title={t("Schließen & Archivieren")} description={t("Wer ein Ticket schließen darf und was danach passiert. Wird mit „Speichern“ oben übernommen.")}>
      <div className="space-y-4">
        <ToggleRow
          label={t("Ersteller darf sein Ticket selbst schließen")}
          hint={p.ticketCreatorCanClose ? t("Ersteller und Team können schließen.") : t("Nur Teammitglieder (Support-Rollen) können schließen – der Ersteller bekommt einen Hinweis.")}
          checked={p.ticketCreatorCanClose}
          onChange={(v) => set({ ticketCreatorCanClose: v })}
        />
        <ToggleRow
          label={t("Geschlossene Tickets automatisch archivieren")}
          hint={t("Nach dem Schließen wird das Transcript gesichert und der Ticketkanal gelöscht. Wird das Ticket vorher wieder geöffnet, passiert nichts.")}
          checked={auto}
          onChange={(v) => set({ ticketAutoArchiveMinutes: v ? 1 : 0 })}
        />
        {auto && (
          <NumberField label={t("Archivieren nach")} value={p.ticketAutoArchiveMinutes} min={1} max={1440} suffix={t("Minute(n) nach dem Schließen")} onChange={(v) => set({ ticketAutoArchiveMinutes: v })} />
        )}
      </div>
    </Panel>
  );
}

function EscalationPanel({ levels, roles, onChange }: { levels: EscalationLevel[]; roles: DRole[]; onChange: (v: EscalationLevel[]) => void }) {
  const upd = (i: number, patch: Partial<EscalationLevel>) => onChange(levels.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const move = (i: number, d: -1 | 1) => { const n = [...levels]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  return (
    <Panel title={t("Eskalation")} description={t("Stufen, an die ein Ticket im Dashboard weitergegeben werden kann – z. B. Senior-Support, Entwickler, Projektleitung. Die Rollen der Stufe bekommen Zugriff auf den Ticketkanal und werden angepingt. Wird mit „Speichern“ oben übernommen.")}>
      <div className="space-y-3">
        {levels.length === 0 && <p className="text-sm text-muted-foreground">{t("Noch keine Stufen angelegt – ohne Stufen ist die Eskalation im Ticket ausgeblendet.")}</p>}
        {levels.map((l, i) => (
          <div key={i} className="rounded-xl border bg-white/[0.02] p-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="nx-num grid size-6 shrink-0 place-items-center rounded-full bg-white/[0.06] text-xs">{i + 1}</span>
              <Input value={l.name} maxLength={40} onChange={(e) => upd(i, { name: e.target.value })} placeholder="z. B. Senior-Support" aria-label={t("Name der Stufe {0}", i + 1)} />
              <Button size="icon-sm" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("Nach oben")}><ArrowUp /></Button>
              <Button size="icon-sm" variant="ghost" disabled={i === levels.length - 1} onClick={() => move(i, 1)} aria-label={t("Nach unten")}><ArrowDown /></Button>
              <Button size="icon-sm" variant="ghost" className="text-destructive" onClick={() => onChange(levels.filter((_, k) => k !== i))} aria-label={t("Stufe {0} entfernen", i + 1)}><Trash2 /></Button>
            </div>
            <RoleMulti value={l.roleIds} onChange={(v) => upd(i, { roleIds: v })} roles={roles} />
          </div>
        ))}
        {levels.length < 5 && (
          <Button variant="secondary" size="sm" onClick={() => onChange([...levels, { name: t("Stufe {0}", levels.length + 1), roleIds: [] }])}><Plus /> {t("Stufe hinzufügen")}</Button>
        )}
      </div>
    </Panel>
  );
}
