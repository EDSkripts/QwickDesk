"use client";

import { useState } from "react";
import { t, intlLocale } from "@/lib/i18n";
import { BookOpen, Globe, KeyRound, Loader2, Pencil, RefreshCw, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import { AI_MODELS, type ModuleConfig } from "@/lib/bot/modules";
import { ChannelMulti, NumberField, RoleMulti, SaveBar, ToggleRow, useModuleConfig, type Channel, type DRole } from "../ui";
import { DiscordMarkdown, DiscordMessage } from "../preview";
import { deleteAiKey, deleteKnowledge, importKnowledgeUrl, refreshKnowledge, saveAiKey, saveKnowledge, testAi, toggleKnowledge } from "./actions";

type Cfg = ModuleConfig<"ai">;
type Entry = { id: string; title: string; content: string; sourceUrl: string | null; enabled: boolean; updatedAt: string; lastFetchedAt: string | null };
type Log = { id: string; user: string; question: string; answer: string | null; error: string | null; createdAt: string };
type Stats = { questions: number; tokens: number; searches: number; costUsd: number };

const EFFORT = { get low() { return t("Schnell (empfohlen für Chat)"); }, get medium() { return t("Gründlicher"); }, get high() { return t("Sehr gründlich (langsamer, teurer)"); } } as const;
const tokensOf = (chars: number) => Math.round(chars / 4);

export function AiEditor({ initial, channels, roles, keyStatus, knowledge, stats, recent }: {
  initial: Cfg; channels: Channel[]; roles: DRole[]; keyStatus: { masked: string | null; fromEnv: boolean }; knowledge: Entry[]; stats: Stats; recent: Log[];
}) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("ai", initial);
  const [domains, setDomains] = useState(cfg.allowedDomains.join("\n"));
  return (
    <div className="space-y-5">
      <KeyPanel status={keyStatus} />

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t("Verhalten")}>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label={t("Name des Assistenten")}><Input value={cfg.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} /></FormRow>
              <FormRow label={t("Modell")} hint={t("Opus antwortet am besten, Haiku am günstigsten.")}>
                <NativeSelect value={cfg.model} onChange={(e) => set({ model: e.target.value as Cfg["model"] })}>
                  {Object.entries(AI_MODELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </NativeSelect>
              </FormRow>
              <FormRow label={t("Denktiefe")}>
                <NativeSelect value={cfg.effort} onChange={(e) => set({ effort: e.target.value as Cfg["effort"] })}>
                  {Object.entries(EFFORT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </NativeSelect>
              </FormRow>
              <NumberField label={t("Antwortlänge höchstens")} suffix={t("Zeichen")} value={cfg.maxAnswerChars} min={200} max={4000} onChange={(v) => set({ maxAnswerChars: v })} />
            </div>
            <FormRow label={t("Anweisungen an die KI")} hint={t("Ton, Rolle, was sie tun und lassen soll. Fakten gehören in die Wissensbasis.")}>
              <Textarea rows={6} maxLength={4000} value={cfg.instructions} onChange={(e) => set({ instructions: e.target.value })} />
            </FormRow>
          </div>
        </Panel>

        <Panel title={t("Wo antwortet der Assistent?")}>
          <div className="space-y-4">
            <ToggleRow label={t("Slash-Befehl /frage")} checked={cfg.slashCommand} onChange={(v) => set({ slashCommand: v })} />
            <ToggleRow label={t("Antworten, wenn der Bot erwähnt wird")} hint={t("z. B. „@QwickDesk wie installiere ich …?“")} checked={cfg.answerOnMention} onChange={(v) => set({ answerOnMention: v })} />
            <FormRow label={t("KI-Kanäle: jede Nachricht beantworten")}><ChannelMulti value={cfg.channelIds} onChange={(v) => set({ channelIds: v })} channels={channels} /></FormRow>
            <FormRow label={t("Nur für diese Rollen")} hint={t("Leer = alle Mitglieder.")}><RoleMulti value={cfg.allowedRoleIds} onChange={(v) => set({ allowedRoleIds: v })} roles={roles} /></FormRow>
            <div className="grid gap-4 sm:grid-cols-3">
              <NumberField label={t("Abklingzeit")} suffix={t("Sek.")} value={cfg.cooldownSec} min={0} max={600} onChange={(v) => set({ cooldownSec: v })} />
              <NumberField label={t("Fragen pro Tag und Person")} hint="0 = unbegrenzt" value={cfg.dailyLimit} min={0} max={1000} onChange={(v) => set({ dailyLimit: v })} />
              <NumberField label={t("Kanalverlauf als Kontext")} suffix={t("Nachr.")} value={cfg.contextMessages} min={0} max={20} onChange={(v) => set({ contextMessages: v })} />
            </div>
          </div>
        </Panel>
      </div>

      <Panel title={t("Websuche")} description={t("Wenn das Wissen nicht reicht, darf die KI im Web suchen und Seiten lesen. Kostet ca. 1 Cent pro Suche zusätzlich.")}>
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto]">
          <ToggleRow label={t("Websuche erlauben")} checked={cfg.webSearch} onChange={(v) => set({ webSearch: v })} />
          <FormRow label={t("Nur diese Webseiten (eine pro Zeile)")} hint={t("Leer = das ganze Web. Unterseiten sind eingeschlossen.")}>
            <Textarea rows={3} value={domains} disabled={!cfg.webSearch} placeholder="example.com"
              onChange={(e) => { setDomains(e.target.value); set({ allowedDomains: e.target.value.split(/[\n,]/).map((d) => d.trim()).filter(Boolean).slice(0, 30) }); }} />
          </FormRow>
          <NumberField label={t("Höchstens Suchen pro Frage")} value={cfg.maxSearches} min={1} max={10} onChange={(v) => set({ maxSearches: v })} />
        </div>
      </Panel>
      <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />

      <KnowledgePanel entries={knowledge} />

      <div className="grid gap-5 xl:grid-cols-2">
        <TestPanel dirty={dirty} />
        <Panel title={t("Nutzung (30 Tage)")} description={t("Kosten sind eine Schätzung nach Anthropic-Listenpreisen.")}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[[t("Fragen"), stats.questions.toLocaleString(intlLocale())], ["Tokens", stats.tokens.toLocaleString(intlLocale())], [t("Websuchen"), stats.searches.toLocaleString(intlLocale())], [t("Kosten ca."), `${stats.costUsd.toLocaleString(intlLocale(), { maximumFractionDigits: 2, minimumFractionDigits: 2 })} $`]].map(([l, v]) => (
              <div key={l} className="rounded-lg border px-3 py-2"><div className="text-xs text-muted-foreground">{l}</div><div className="nx-num text-lg font-semibold">{v}</div></div>
            ))}
          </div>
          <h3 className="mb-2 mt-5 text-sm font-medium">{t("Letzte Fragen")}</h3>
          {recent.length === 0 ? <p className="text-sm text-muted-foreground">{t("Noch keine Fragen.")}</p> : (
            <ul className="space-y-2.5 text-sm">
              {recent.map((r) => (
                <li key={r.id} className="rounded-lg border px-3 py-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{r.user}</span><span>{fmtRelative(new Date(r.createdAt))}</span></div>
                  <p className="mt-1 line-clamp-2">{r.question}</p>
                  {r.error ? <p className="mt-1 text-xs text-destructive">{r.error}</p> : <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{r.answer}</p>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function KeyPanel({ status }: { status: { masked: string | null; fromEnv: boolean } }) {
  const { run, pending } = useAction();
  const [key, setKey] = useState("");
  return (
    <Panel title={t("Claude-API-Schlüssel")} description={t("Die KI läuft über die Claude-API von Anthropic. Der Schlüssel wird verschlüsselt gespeichert und nie wieder vollständig angezeigt.")}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex items-center gap-2 text-sm">
          <KeyRound className="size-4 text-brand" />
          {status.masked ? <><Pill tone="success">{t("hinterlegt")}</Pill><span className="font-mono text-muted-foreground">{status.masked}</span>{status.fromEnv && <span className="text-xs text-muted-foreground">{t("(aus der Serverkonfiguration)")}</span>}</> : <Pill tone="warning">{t("fehlt")}</Pill>}
        </div>
        <form className="flex min-w-[280px] flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => saveAiKey({ apiKey: key }), { onSuccess: () => setKey("") }); }}>
          <Input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={status.masked ? t("Neuen Schlüssel einfügen, um ihn zu ersetzen") : "sk-ant-…"} />
          <Button type="submit" disabled={pending || key.trim().length < 20}>{pending ? <Loader2 className="animate-spin" /> : null} {t("Prüfen & speichern")}</Button>
        </form>
        {status.masked && !status.fromEnv && (
          <ConfirmButton title={t("Schlüssel entfernen?")} description={t("Der KI-Assistent antwortet danach nicht mehr.")} variant="ghost" size="sm" pending={pending} onConfirm={() => run(() => deleteAiKey({}))}>
            <Trash2 /> {t("Entfernen")}
          </ConfirmButton>
        )}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{t("Einen Schlüssel erstellst du unter console.anthropic.com → „API Keys“. Abgerechnet wird nach Nutzung über dein Anthropic-Konto.")}</p>
    </Panel>
  );
}

function KnowledgePanel({ entries }: { entries: Entry[] }) {
  const { run, pending } = useAction();
  const [draft, setDraft] = useState<{ id?: string; title: string; content: string; enabled: boolean } | null>(null);
  const [url, setUrl] = useState("");
  const total = entries.filter((e) => e.enabled).reduce((s, e) => s + e.content.length, 0);
  return (
    <Panel title={t("Wissensbasis")} description={t("Alles hier liest die KI vor jeder Antwort. Aktiv: {0} Einträge · ca. {1} Tokens.", entries.filter((e) => e.enabled).length, tokensOf(total).toLocaleString(intlLocale()))}
      actions={<Button size="sm" variant="secondary" onClick={() => setDraft({ title: "", content: "", enabled: true })}><BookOpen /> {t("Text hinzufügen")}</Button>}>
      <form className="mb-4 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => importKnowledgeUrl({ url }), { onSuccess: () => setUrl("") }); }}>
        <Globe className="size-4 text-muted-foreground" />
        <Input className="min-w-[260px] flex-1" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t("https://www.example.com/… – Seite als Wissen übernehmen")} />
        <Button type="submit" variant="secondary" disabled={pending || !url}>{pending ? <Loader2 className="animate-spin" /> : null} {t("Übernehmen")}</Button>
      </form>
      {total > 400_000 && <div className="mb-4"><p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">{t("Die Wissensbasis ist sehr groß. Jede Antwort wird dadurch teurer – pausiere Einträge, die selten gebraucht werden.")}</p></div>}

      {draft && (
        <form className="mb-4 space-y-3 rounded-lg border p-3" onSubmit={(e) => { e.preventDefault(); void run(() => saveKnowledge(draft), { onSuccess: () => setDraft(null) }); }}>
          <FormRow label={t("Titel")}><Input value={draft.title} maxLength={200} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder={t("z. B. Installation unserer Mods")} /></FormRow>
          <FormRow label={t("Inhalt")} hint={t("Fakten, Anleitungen, FAQ, Regeln … so konkret wie möglich.")}><Textarea rows={10} maxLength={60_000} value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} /></FormRow>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setDraft(null)}>{t("Abbrechen")}</Button>
            <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} {t("Speichern")}</Button>
          </div>
        </form>
      )}

      {entries.length === 0 ? <EmptyState title={t("Noch kein Wissen")} description={t("Füge Texte hinzu oder übernimm Seiten eurer Webseite – die KI antwortet dann mit euren Informationen.")} /> : (
        <ul className="divide-y rounded-lg border">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <Switch checked={e.enabled} disabled={pending} onCheckedChange={(v) => run(() => toggleKnowledge({ id: e.id, enabled: v }))} />
              <div className="min-w-0 flex-1">
                <div className={e.enabled ? "truncate text-sm font-medium" : "truncate text-sm text-muted-foreground"}>{e.title}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {e.sourceUrl ? <>🌐 {e.sourceUrl} {t("· geladen")} {fmtRelative(new Date(e.lastFetchedAt ?? e.updatedAt))}</> : <>{t("✍️ eigener Text ·")} {fmtRelative(new Date(e.updatedAt))}</>} {t("· ca.")} {tokensOf(e.content.length).toLocaleString(intlLocale())} Tokens
                </div>
              </div>
              {e.sourceUrl && <Button size="icon-sm" variant="ghost" title={t("Neu laden")} disabled={pending} onClick={() => run(() => refreshKnowledge({ id: e.id }))}><RefreshCw /></Button>}
              <Button size="icon-sm" variant="ghost" title={t("Bearbeiten")} onClick={() => setDraft({ id: e.id, title: e.title, content: e.content, enabled: e.enabled })}><Pencil /></Button>
              <ConfirmButton title={t("„{0}“ löschen?", e.title)} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteKnowledge({ id: e.id }))}><Trash2 /></ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function TestPanel({ dirty }: { dirty: boolean }) {
  const { run, pending } = useAction();
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<{ text: string; sources: { title: string; url: string }[]; costUsd: number; usage: { webSearches: number; cacheRead: number } } | null>(null);
  return (
    <Panel title={t("Testfrage")} description={t("Fragt die KI mit den gespeicherten Einstellungen und dem aktuellen Wissen – kostet wie eine echte Frage.")}>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => testAi({ question: q }), { refresh: false, onSuccess: (r) => { if (r.ok && r.data) setAnswer(r.data); } }); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} maxLength={1000} placeholder={t("z. B. Wie öffne ich ein Support-Ticket?")} />
        <Button type="submit" disabled={pending || q.trim().length < 3}>{pending ? <Loader2 className="animate-spin" /> : <Send />} {t("Fragen")}</Button>
      </form>
      {dirty && <p className="mt-2 text-xs text-warning">{t("Ungespeicherte Änderungen werden für den Test noch nicht verwendet.")}</p>}
      {answer && (
        <div className="mt-4">
          <DiscordMessage><DiscordMarkdown text={answer.text} /></DiscordMessage>
          {answer.sources.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{t("Quellen:")} {answer.sources.map((s) => s.title).join(" · ")}</p>}
          <p className="mt-1 text-xs text-muted-foreground">{t("ca.")} {answer.costUsd.toLocaleString(intlLocale(), { maximumFractionDigits: 4 })} $ · {answer.usage.webSearches} {t("Websuche(n)")}{answer.usage.cacheRead ? t(" · Wissen aus dem Cache") : ""}</p>
        </div>
      )}
    </Panel>
  );
}
