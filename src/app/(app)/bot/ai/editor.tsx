"use client";

import { useState } from "react";
import { BookOpen, Cpu, Download, Globe, KeyRound, Loader2, Pencil, RefreshCw, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormRow, NativeSelect } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import { AI_MODELS, EMBED_MODELS, LOCAL_MODELS, type ModuleConfig } from "@/lib/bot/modules";
import { ChannelMulti, NumberField, RoleMulti, SaveBar, ToggleRow, useModuleConfig, type Channel, type DRole } from "../ui";
import { DiscordMarkdown, DiscordMessage } from "../preview";
import { deleteAiKey, deleteKnowledge, importKnowledgeUrl, pullLocalModel, refreshKnowledge, reindexKnowledge, saveAiKey, saveKnowledge, testAi, toggleKnowledge } from "./actions";

type Cfg = ModuleConfig<"ai">;
type Entry = { id: string; title: string; content: string; sourceUrl: string | null; enabled: boolean; updatedAt: string; lastFetchedAt: string | null };
type Log = { id: string; user: string; question: string; answer: string | null; error: string | null; createdAt: string; provider: string; context: string; durationMs: number | null };
type Local = {
  url: string; reachable: boolean; models: { name: string; gb: number }[]; hasChatModel: boolean; hasEmbedModel: boolean;
  index: { entries: number; indexed: number; chunks: number };
};
type Category = { id: string; label: string };
const CONTEXT_LABEL: Record<string, string> = { frage: "Frage", ticket: "Ticket", bewerbung: "Bewerbung", test: "Test" };
type Stats = { questions: number; tokens: number; searches: number; costUsd: number };

const EFFORT = { low: "Schnell (empfohlen für Chat)", medium: "Gründlicher", high: "Sehr gründlich (langsamer, teurer)" } as const;
const tokensOf = (chars: number) => Math.round(chars / 4);

export function AiEditor({ initial, channels, roles, keyStatus, knowledge, stats, recent, local, ticketCategories }: {
  initial: Cfg; channels: Channel[]; roles: DRole[]; keyStatus: { masked: string | null; fromEnv: boolean }; knowledge: Entry[]; stats: Stats; recent: Log[];
  local: Local; ticketCategories: Category[];
}) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("ai", initial);
  const [domains, setDomains] = useState(cfg.allowedDomains.join("\n"));
  const isLocal = cfg.provider === "local";
  return (
    <div className="space-y-5">
      <Panel title="Welche KI antwortet?" description="Claude-API: beste Qualität, kostet pro Frage. Eigene KI: Open-Source-Modell auf eurem Server – keine Kosten pro Frage, Daten bleiben bei euch, aber langsamer (ohne Grafikkarte ca. 15–60 Sekunden).">
        <div className="grid gap-3 sm:grid-cols-2">
          {([["claude", "Claude-API (Anthropic)", "Schnell und sehr gut, mit optionaler Websuche."], ["local", "Eigene KI (Ollama)", "Läuft auf eurem Server, nutzt nur eure Wissensbasis."]] as const).map(([v, l, d]) => (
            <button key={v} type="button" onClick={() => set({ provider: v })}
              className={`rounded-lg border px-4 py-3 text-left transition-colors ${cfg.provider === v ? "border-brand bg-brand/10" : "hover:bg-white/[0.03]"}`}>
              <div className="flex items-center gap-2 text-sm font-medium">{v === "local" ? <Cpu className="size-4" /> : <KeyRound className="size-4" />}{l}{cfg.provider === v && <Pill tone="brand">aktiv</Pill>}</div>
              <div className="mt-1 text-xs text-muted-foreground">{d}</div>
            </button>
          ))}
        </div>
      </Panel>

      {isLocal && <LocalPanel cfg={cfg} set={set} local={local} />}
      {(!isLocal || cfg.fallbackToClaude) && <KeyPanel status={keyStatus} />}

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Verhalten">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label="Name des Assistenten"><Input value={cfg.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} /></FormRow>
              {(!isLocal || cfg.fallbackToClaude) && <>
                <FormRow label={isLocal ? "Claude-Modell (Ausweich)" : "Modell"} hint="Opus antwortet am besten, Haiku am günstigsten.">
                  <NativeSelect value={cfg.model} onChange={(e) => set({ model: e.target.value as Cfg["model"] })}>
                    {Object.entries(AI_MODELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </NativeSelect>
                </FormRow>
                <FormRow label="Denktiefe">
                  <NativeSelect value={cfg.effort} onChange={(e) => set({ effort: e.target.value as Cfg["effort"] })}>
                    {Object.entries(EFFORT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </NativeSelect>
                </FormRow>
              </>}
              <NumberField label="Antwortlänge höchstens" suffix="Zeichen" value={cfg.maxAnswerChars} min={200} max={4000} onChange={(v) => set({ maxAnswerChars: v })} />
            </div>
            <FormRow label="Anweisungen an die KI" hint="Ton, Rolle, was sie tun und lassen soll. Fakten gehören in die Wissensbasis.">
              <Textarea rows={6} maxLength={4000} value={cfg.instructions} onChange={(e) => set({ instructions: e.target.value })} />
            </FormRow>
          </div>
        </Panel>

        <Panel title="Wo antwortet der Assistent?">
          <div className="space-y-4">
            <ToggleRow label="Slash-Befehl /frage" checked={cfg.slashCommand} onChange={(v) => set({ slashCommand: v })} />
            <ToggleRow label="Antworten, wenn der Bot erwähnt wird" hint="z. B. „@Maavim-Modding-Bot wie installiere ich …?“" checked={cfg.answerOnMention} onChange={(v) => set({ answerOnMention: v })} />
            <FormRow label="KI-Kanäle: jede Nachricht beantworten"><ChannelMulti value={cfg.channelIds} onChange={(v) => set({ channelIds: v })} channels={channels} /></FormRow>
            <FormRow label="Nur für diese Rollen" hint="Leer = alle Mitglieder."><RoleMulti value={cfg.allowedRoleIds} onChange={(v) => set({ allowedRoleIds: v })} roles={roles} /></FormRow>
            <div className="grid gap-4 sm:grid-cols-3">
              <NumberField label="Abklingzeit" suffix="Sek." value={cfg.cooldownSec} min={0} max={600} onChange={(v) => set({ cooldownSec: v })} />
              <NumberField label="Fragen pro Tag und Person" hint="0 = unbegrenzt" value={cfg.dailyLimit} min={0} max={1000} onChange={(v) => set({ dailyLimit: v })} />
              <NumberField label="Kanalverlauf als Kontext" suffix="Nachr." value={cfg.contextMessages} min={0} max={20} onChange={(v) => set({ contextMessages: v })} />
            </div>
          </div>
        </Panel>
      </div>

      {!isLocal && <Panel title="Websuche" description="Wenn das Wissen nicht reicht, darf die KI im Web suchen und Seiten lesen. Kostet ca. 1 Cent pro Suche zusätzlich.">
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto]">
          <ToggleRow label="Websuche erlauben" checked={cfg.webSearch} onChange={(v) => set({ webSearch: v })} />
          <FormRow label="Nur diese Webseiten (eine pro Zeile)" hint="Leer = das ganze Web. Unterseiten sind eingeschlossen.">
            <Textarea rows={3} value={domains} disabled={!cfg.webSearch} placeholder="maavim-modding.com"
              onChange={(e) => { setDomains(e.target.value); set({ allowedDomains: e.target.value.split(/[\n,]/).map((d) => d.trim()).filter(Boolean).slice(0, 30) }); }} />
          </FormRow>
          <NumberField label="Höchstens Suchen pro Frage" value={cfg.maxSearches} min={1} max={10} onChange={(v) => set({ maxSearches: v })} />
        </div>
      </Panel>}

      <TicketAppPanel cfg={cfg} set={set} categories={ticketCategories} />
      <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />

      <KnowledgePanel entries={knowledge} />

      <div className="grid gap-5 xl:grid-cols-2">
        <TestPanel dirty={dirty} />
        <Panel title="Nutzung (30 Tage)" description="Kosten sind eine Schätzung nach Anthropic-Listenpreisen. Die eigene KI kostet nichts pro Frage.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[["Fragen", stats.questions.toLocaleString("de-DE")], ["Tokens", stats.tokens.toLocaleString("de-DE")], ["Websuchen", stats.searches.toLocaleString("de-DE")], ["Kosten ca.", `${stats.costUsd.toLocaleString("de-DE", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} $`]].map(([l, v]) => (
              <div key={l} className="rounded-lg border px-3 py-2"><div className="text-xs text-muted-foreground">{l}</div><div className="nx-num text-lg font-semibold">{v}</div></div>
            ))}
          </div>
          <h3 className="mb-2 mt-5 text-sm font-medium">Letzte Fragen</h3>
          {recent.length === 0 ? <p className="text-sm text-muted-foreground">Noch keine Fragen.</p> : (
            <ul className="space-y-2.5 text-sm">
              {recent.map((r) => (
                <li key={r.id} className="rounded-lg border px-3 py-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="flex min-w-0 items-center gap-1.5"><span className="truncate">{r.user}</span><Pill>{CONTEXT_LABEL[r.context] ?? r.context}</Pill>{r.provider === "local" && <Pill tone="violet">eigene KI</Pill>}</span>
                    <span className="shrink-0">{r.durationMs ? `${(r.durationMs / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} s · ` : ""}{fmtRelative(new Date(r.createdAt))}</span>
                  </div>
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
    <Panel title="Claude-API-Schlüssel" description="Die KI läuft über die Claude-API von Anthropic. Der Schlüssel wird verschlüsselt gespeichert und nie wieder vollständig angezeigt.">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex items-center gap-2 text-sm">
          <KeyRound className="size-4 text-brand" />
          {status.masked ? <><Pill tone="success">hinterlegt</Pill><span className="font-mono text-muted-foreground">{status.masked}</span>{status.fromEnv && <span className="text-xs text-muted-foreground">(aus der Serverkonfiguration)</span>}</> : <Pill tone="warning">fehlt</Pill>}
        </div>
        <form className="flex min-w-[280px] flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => saveAiKey({ apiKey: key }), { onSuccess: () => setKey("") }); }}>
          <Input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={status.masked ? "Neuen Schlüssel einfügen, um ihn zu ersetzen" : "sk-ant-…"} />
          <Button type="submit" disabled={pending || key.trim().length < 20}>{pending ? <Loader2 className="animate-spin" /> : null} Prüfen & speichern</Button>
        </form>
        {status.masked && !status.fromEnv && (
          <ConfirmButton title="Schlüssel entfernen?" description="Der KI-Assistent antwortet danach nicht mehr." variant="ghost" size="sm" pending={pending} onConfirm={() => run(() => deleteAiKey({}))}>
            <Trash2 /> Entfernen
          </ConfirmButton>
        )}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Einen Schlüssel erstellst du unter console.anthropic.com → „API Keys“. Abgerechnet wird nach Nutzung über dein Anthropic-Konto.</p>
    </Panel>
  );
}

function KnowledgePanel({ entries }: { entries: Entry[] }) {
  const { run, pending } = useAction();
  const [draft, setDraft] = useState<{ id?: string; title: string; content: string; enabled: boolean } | null>(null);
  const [url, setUrl] = useState("");
  const total = entries.filter((e) => e.enabled).reduce((s, e) => s + e.content.length, 0);
  return (
    <Panel title="Wissensbasis" description={`Alles hier liest die KI vor jeder Antwort. Aktiv: ${entries.filter((e) => e.enabled).length} Einträge · ca. ${tokensOf(total).toLocaleString("de-DE")} Tokens.`}
      actions={<Button size="sm" variant="secondary" onClick={() => setDraft({ title: "", content: "", enabled: true })}><BookOpen /> Text hinzufügen</Button>}>
      <form className="mb-4 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => importKnowledgeUrl({ url }), { onSuccess: () => setUrl("") }); }}>
        <Globe className="size-4 text-muted-foreground" />
        <Input className="min-w-[260px] flex-1" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.maavim-modding.com/… – Seite als Wissen übernehmen" />
        <Button type="submit" variant="secondary" disabled={pending || !url}>{pending ? <Loader2 className="animate-spin" /> : null} Übernehmen</Button>
      </form>
      {total > 400_000 && <div className="mb-4"><p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">Die Wissensbasis ist sehr groß. Jede Antwort wird dadurch teurer – pausiere Einträge, die selten gebraucht werden.</p></div>}

      {draft && (
        <form className="mb-4 space-y-3 rounded-lg border p-3" onSubmit={(e) => { e.preventDefault(); void run(() => saveKnowledge(draft), { onSuccess: () => setDraft(null) }); }}>
          <FormRow label="Titel"><Input value={draft.title} maxLength={200} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="z. B. Installation unserer Mods" /></FormRow>
          <FormRow label="Inhalt" hint="Fakten, Anleitungen, FAQ, Regeln … so konkret wie möglich."><Textarea rows={10} maxLength={60_000} value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} /></FormRow>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setDraft(null)}>Abbrechen</Button>
            <Button type="submit" disabled={pending}>{pending ? <Loader2 className="animate-spin" /> : null} Speichern</Button>
          </div>
        </form>
      )}

      {entries.length === 0 ? <EmptyState title="Noch kein Wissen" description="Füge Texte hinzu oder übernimm Seiten eurer Webseite – die KI antwortet dann mit euren Informationen." /> : (
        <ul className="divide-y rounded-lg border">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <Switch checked={e.enabled} disabled={pending} onCheckedChange={(v) => run(() => toggleKnowledge({ id: e.id, enabled: v }))} />
              <div className="min-w-0 flex-1">
                <div className={e.enabled ? "truncate text-sm font-medium" : "truncate text-sm text-muted-foreground"}>{e.title}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {e.sourceUrl ? <>🌐 {e.sourceUrl} · geladen {fmtRelative(new Date(e.lastFetchedAt ?? e.updatedAt))}</> : <>✍️ eigener Text · {fmtRelative(new Date(e.updatedAt))}</>} · ca. {tokensOf(e.content.length).toLocaleString("de-DE")} Tokens
                </div>
              </div>
              {e.sourceUrl && <Button size="icon-sm" variant="ghost" title="Neu laden" disabled={pending} onClick={() => run(() => refreshKnowledge({ id: e.id }))}><RefreshCw /></Button>}
              <Button size="icon-sm" variant="ghost" title="Bearbeiten" onClick={() => setDraft({ id: e.id, title: e.title, content: e.content, enabled: e.enabled })}><Pencil /></Button>
              <ConfirmButton title={`„${e.title}“ löschen?`} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteKnowledge({ id: e.id }))}><Trash2 /></ConfirmButton>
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
  const [answer, setAnswer] = useState<{
    text: string; sources: { title: string; url: string }[]; costUsd: number; usage: { webSearches: number; cacheRead: number };
    provider: "claude" | "local"; durationMs: number; snippets: { title: string; score: number }[]; fellBack: boolean;
  } | null>(null);
  return (
    <Panel title="Testfrage" description="Fragt die KI mit den gespeicherten Einstellungen und dem aktuellen Wissen – bei Claude kostet das wie eine echte Frage.">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => testAi({ question: q }), { refresh: false, onSuccess: (r) => { if (r.ok && r.data) setAnswer(r.data); } }); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} maxLength={1000} placeholder="z. B. Wie öffne ich ein Support-Ticket?" />
        <Button type="submit" disabled={pending || q.trim().length < 3}>{pending ? <Loader2 className="animate-spin" /> : <Send />} Fragen</Button>
      </form>
      {dirty && <p className="mt-2 text-xs text-warning">Ungespeicherte Änderungen werden für den Test noch nicht verwendet.</p>}
      {answer && (
        <div className="mt-4">
          <DiscordMessage><DiscordMarkdown text={answer.text} /></DiscordMessage>
          {answer.sources.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Quellen: {answer.sources.map((s) => s.title).join(" · ")}</p>}
          <p className="mt-1 text-xs text-muted-foreground">
            {(answer.durationMs / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} s · {answer.provider === "local" ? "eigene KI · kostenlos" : <>ca. {answer.costUsd.toLocaleString("de-DE", { maximumFractionDigits: 4 })} $ · {answer.usage.webSearches} Websuche(n){answer.usage.cacheRead ? " · Wissen aus dem Cache" : ""}</>}
            {answer.fellBack && " · eigene KI nicht erreichbar, Claude hat übernommen"}
          </p>
          {answer.provider === "local" && (
            <p className="mt-1 text-xs text-muted-foreground">Verwendetes Wissen: {answer.snippets.length ? answer.snippets.map((s) => `${s.title} (${s.score.toLocaleString("de-DE")})`).join(" · ") : "keins gefunden"}</p>
          )}
        </div>
      )}
    </Panel>
  );
}

function LocalPanel({ cfg, set, local }: { cfg: Cfg; set: (p: Partial<Cfg>) => void; local: Local }) {
  const { run, pending } = useAction();
  const known = LOCAL_MODELS.some((m) => m.id === cfg.localModel);
  const [custom, setCustom] = useState(!known);
  const has = (name: string) => local.models.some((m) => m.name === name || m.name === `${name}:latest`);
  const status = !local.reachable ? <Pill tone="danger" dot>Ollama nicht erreichbar</Pill>
    : !local.hasChatModel || !local.hasEmbedModel ? <Pill tone="warning" dot>Modell fehlt</Pill>
      : local.index.indexed < local.index.entries ? <Pill tone="warning" dot>Wissen nicht vollständig indiziert</Pill>
        : <Pill tone="success" dot>bereit</Pill>;
  return (
    <Panel title="Eigene KI" description={`Läuft über Ollama (${local.url}). Änderungen an Modellen gelten nach dem Speichern.`} actions={status}>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-4">
          <FormRow label="Sprachmodell" hint="7–8B-Modelle schreiben gutes Deutsch, brauchen aber ca. 5–6 GB RAM. 3B ist schneller, aber einfacher.">
            {custom
              ? <Input value={cfg.localModel} maxLength={100} onChange={(e) => set({ localModel: e.target.value.trim() })} placeholder="z. B. mistral:7b" />
              : <NativeSelect value={cfg.localModel} onChange={(e) => e.target.value === "__custom" ? setCustom(true) : set({ localModel: e.target.value })}>
                  {LOCAL_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                  <option value="__custom">Anderes Modell …</option>
                </NativeSelect>}
          </FormRow>
          <FormRow label="Embedding-Modell (Wissenssuche)" hint="Wandelt Wissen und Fragen in Vektoren, um passende Abschnitte zu finden. Nach einem Wechsel neu indizieren.">
            <NativeSelect value={cfg.embedModel} onChange={(e) => set({ embedModel: e.target.value })}>
              {EMBED_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              {!EMBED_MODELS.some((m) => m.id === cfg.embedModel) && <option value={cfg.embedModel}>{cfg.embedModel}</option>}
            </NativeSelect>
          </FormRow>
          <div className="flex flex-wrap gap-2">
            {[cfg.localModel, cfg.embedModel].map((name) => has(name)
              ? <Pill key={name} tone="success">{name} geladen</Pill>
              : <Button key={name} size="sm" variant="secondary" disabled={pending || !local.reachable} onClick={() => run(() => pullLocalModel({ model: name }), { refresh: false })}><Download /> {name} herunterladen</Button>)}
          </div>
          {local.models.length > 0 && <p className="text-xs text-muted-foreground">Auf dem Server: {local.models.map((m) => `${m.name} (${m.gb.toLocaleString("de-DE")} GB)`).join(" · ")}</p>}
        </div>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label="Wissens-Abschnitte pro Frage" value={cfg.knowledgeChunks} min={1} max={12} onChange={(v) => set({ knowledgeChunks: v })} />
            <NumberField label="Kontextfenster" suffix="Tokens" hint="Mehr = mehr Wissen, aber langsamer." value={cfg.numCtx} min={1024} max={32768} onChange={(v) => set({ numCtx: v })} />
            <NumberField label="Zeitlimit pro Antwort" suffix="Sek." value={cfg.localTimeoutSec} min={15} max={600} onChange={(v) => set({ localTimeoutSec: v })} />
          </div>
          <ToggleRow label="Bei Ausfall an Claude weitergeben" hint="Wenn die eigene KI nicht antwortet, übernimmt die Claude-API (braucht einen Schlüssel, kostet pro Frage)." checked={cfg.fallbackToClaude} onChange={(v) => set({ fallbackToClaude: v })} />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm">
            <span>Wissen indiziert: <b className="nx-num">{local.index.indexed}</b> von <b className="nx-num">{local.index.entries}</b> Einträgen · {local.index.chunks} Abschnitte</span>
            <Button size="sm" variant="secondary" disabled={pending || !local.reachable || !local.hasEmbedModel} onClick={() => run(() => reindexKnowledge({}))}>{pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Neu indizieren</Button>
          </div>
        </div>
      </div>
    </Panel>
  );
}

function TicketAppPanel({ cfg, set, categories }: { cfg: Cfg; set: (p: Partial<Cfg>) => void; categories: Category[] }) {
  const toggleCat = (id: string, on: boolean) => set({ ticketCategoryIds: on ? [...cfg.ticketCategoryIds, id] : cfg.ticketCategoryIds.filter((x) => x !== id) });
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Panel title="Tickets" description="Die KI liest neue Tickets mit und antwortet dem Ersteller aus der Wissensbasis – bis ein Teammitglied schreibt oder das Ticket übernimmt.">
        <div className="space-y-4">
          <ToggleRow label="In Tickets automatisch antworten" checked={cfg.ticketReply} onChange={(v) => set({ ticketReply: v })} />
          <NumberField label="Höchstens KI-Antworten pro Ticket" value={cfg.ticketMaxReplies} min={1} max={20} onChange={(v) => set({ ticketMaxReplies: v })} />
          <FormRow label="Nur in diesen Kategorien" hint="Nichts angehakt = alle Kategorien.">
            <div className="flex flex-wrap gap-2">
              {categories.length === 0 ? <span className="text-sm text-muted-foreground">Noch keine Ticket-Kategorien.</span> : categories.map((c) => (
                <label key={c.id} className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm">
                  <input type="checkbox" checked={cfg.ticketCategoryIds.includes(c.id)} disabled={!cfg.ticketReply} onChange={(e) => toggleCat(c.id, e.target.checked)} />{c.label}
                </label>
              ))}
            </div>
          </FormRow>
        </div>
      </Panel>
      <Panel title="Bewerbungen" description="Die KI schreibt Bewerbern eine persönliche Direktnachricht. Sie entscheidet nie über Bewerbungen und nennt nur den Status aus NEXORA.">
        <div className="space-y-4">
          <ToggleRow label="Nach dem Eingang eine DM schicken" hint="Bedankt sich, geht auf die Bewerbung ein und erklärt den Ablauf." checked={cfg.applicationDm} onChange={(v) => set({ applicationDm: v })} />
          <ToggleRow label="Fragen von Bewerbern per DM beantworten" hint="Nur Personen mit einer Bewerbung. Abklingzeit und Tageslimit gelten auch hier." checked={cfg.applicationDmReplies} onChange={(v) => set({ applicationDmReplies: v })} />
        </div>
      </Panel>
    </div>
  );
}
