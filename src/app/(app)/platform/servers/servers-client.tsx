"use client";

import { useMemo, useState } from "react";
import { t as tt, intlLocale } from "@/lib/i18n";
import Link from "next/link";
import { Blocks, Bot, Database, Search, Server, Settings2, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { EmptyState, Panel, Pill, StatCard } from "@/components/common/page";
import { useAction } from "@/components/common/use-action";
import { fmtDate } from "@/lib/format";
import { GUILD_FEATURES, GUILD_FEATURE_KEYS, type GuildFeatureKey, type GuildFeatures } from "@/lib/platform-features";
import { setAllServerModules, setServerFeature } from "./actions";

export type ServerRow = {
  id: string; name: string; icon: string | null; members: number; joinedAt: string; botPresent: boolean;
  tenant: "ready" | "pending" | "error" | "none"; owner: string | null; managers: number;
  customBot: { name: string; status: string } | null; features: GuildFeatures;
};

const TENANT: Record<ServerRow["tenant"], { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  ready: { get label() { return tt("Datenbank bereit"); }, tone: "success" },
  pending: { get label() { return tt("Wird eingerichtet"); }, tone: "warning" },
  error: { get label() { return tt("Einrichtung fehlgeschlagen"); }, tone: "danger" },
  none: { get label() { return tt("Noch nicht verwaltet"); }, tone: "neutral" },
};

type Filter = "all" | "active" | "left" | "unlocked";
const FILTERS: [Filter, string][] = [["all", "Alle"], ["active", "Bot auf dem Server"], ["left", "Bot entfernt"], ["unlocked", "Mit Freischaltung"]];

export function ServersOverview({ rows, initialQuery }: { rows: ServerRow[]; initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<Filter>("all");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "active" && !r.botPresent) return false;
      if (filter === "left" && r.botPresent) return false;
      if (filter === "unlocked" && !Object.keys(r.features).length) return false;
      return !q || r.name.toLowerCase().includes(q) || r.id.includes(q) || (r.owner ?? "").toLowerCase().includes(q);
    });
  }, [rows, query, filter]);

  const active = rows.filter((r) => r.botPresent).length;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={tt("Server gesamt")} value={rows.length} icon={Server} />
        <StatCard label={tt("Bot auf dem Server")} value={active} icon={Bot} />
        <StatCard label={tt("Mit eigener Datenbank")} value={rows.filter((r) => r.tenant === "ready").length} icon={Database} />
        <StatCard label={tt("Mitglieder gesamt")} value={rows.reduce((n, r) => n + r.members, 0).toLocaleString(intlLocale())} icon={Users} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tt("Server, ID oder Besitzer suchen")} className="pl-9" aria-label={tt("Server suchen")} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${filter === k ? "border-white/30 bg-white/10 text-foreground" : "border-white/10 text-muted-foreground hover:text-foreground"}`}
            >
              {tt(label)}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={Server} title={rows.length ? tt("Kein Server gefunden") : tt("Noch keine Server")} description={rows.length ? tt("Passe die Suche oder den Filter an.") : tt("Sobald der QwickDesk-Bot auf einen Server eingeladen wird, erscheint er hier.")} />
      ) : (
        <div className="space-y-3">{visible.map((r) => <ServerCard key={r.id} row={r} />)}</div>
      )}
    </div>
  );
}

function ServerCard({ row: r }: { row: ServerRow }) {
  const t = TENANT[r.tenant];
  return (
    <Panel>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {r.icon ? <img src={r.icon} alt="" className="size-12 shrink-0 rounded-xl" /> : <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-white/[0.06] text-sm font-medium">{r.name.slice(0, 2).toUpperCase()}</div>}
          <div className="min-w-0">
            <p className="truncate text-[15px] font-medium">{r.name}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              ID {r.id} · {r.members.toLocaleString(intlLocale())} {tt("Mitglieder · seit")} {fmtDate(r.joinedAt)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {r.owner ? tt("Besitzer: {0}", r.owner) : tt("Besitzer noch nicht angemeldet")}{r.managers ? tt(" · {0} {1} im Dashboard", r.managers, r.managers === 1 ? tt("Verwalter") : tt("Verwalter")) : ""}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Pill tone={r.botPresent ? "success" : "danger"} dot>{r.botPresent ? tt("Bot auf dem Server") : tt("Bot entfernt")}</Pill>
              <Pill tone={t.tone}>{t.label}</Pill>
              {r.customBot && <Pill tone={r.customBot.status === "ONLINE" ? "success" : r.customBot.status === "ERROR" ? "danger" : "warning"}>{tt("Eigener Bot:")} {r.customBot.name}</Pill>}
            </div>
          </div>
        </div>

        <div className="w-full shrink-0 space-y-2 lg:w-80">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Settings2 className="size-3.5" /> {tt("Bereiche")}</p>
          {FEATURE_KEYS.map((k) => <FeatureSwitch key={k} guildId={r.id} feature={k} enabled={!!r.features[k]} />)}
          <p className="flex items-center gap-1.5 pt-2 text-xs font-medium text-muted-foreground"><Blocks className="size-3.5" /> {tt("Module")} <span className="font-normal">({MODULE_FEATURE_KEYS.filter((k) => r.features[k]).length}/{MODULE_FEATURE_KEYS.length} {tt("frei)")}</span></p>
          <div className="grid gap-1.5">{MODULE_FEATURE_KEYS.map((k) => <ModuleSwitch key={k} guildId={r.id} feature={k} enabled={!!r.features[k]} />)}</div>
          <BulkModules guildId={r.id} />
          <Link href={`/servers/${r.id}`} className="inline-block pt-1 text-xs text-muted-foreground hover:text-foreground">{tt("Server-Seite öffnen →")}</Link>
        </div>
      </div>
    </Panel>
  );
}

const FEATURE_KEYS = GUILD_FEATURE_KEYS.filter((k) => GUILD_FEATURES[k].group === "feature");
const MODULE_FEATURE_KEYS = GUILD_FEATURE_KEYS.filter((k) => GUILD_FEATURES[k].group === "module");

function BulkModules({ guildId }: { guildId: string }) {
  const { run, pending } = useAction();
  return (
    <div className="flex gap-2 pt-1">
      <button type="button" disabled={pending} onClick={() => run(() => setAllServerModules({ guildId, enabled: true }))} className="rounded-full border border-white/10 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-white/30 hover:text-foreground disabled:opacity-50">{tt("Alle freischalten")}</button>
      <button type="button" disabled={pending} onClick={() => run(() => setAllServerModules({ guildId, enabled: false }))} className="rounded-full border border-white/10 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-white/30 hover:text-foreground disabled:opacity-50">{tt("Alle sperren")}</button>
    </div>
  );
}

/** Kompakter Schalter pro Modul – aus = auf dem Server steht „In Arbeit“. */
function ModuleSwitch({ guildId, feature, enabled }: { guildId: string; feature: GuildFeatureKey; enabled: boolean }) {
  const { run, pending } = useAction();
  const f = GUILD_FEATURES[feature];
  return (
    <label className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-1.5">
      <span className="min-w-0 flex-1 truncate text-sm">{f.label}</span>
      {!enabled && <span className="rounded-full border border-warning/30 px-1.5 text-[10px] text-warning">{tt("In Arbeit")}</span>}
      <Switch checked={enabled} disabled={pending} aria-label={tt("{0} für diesen Server freischalten", f.label)} onCheckedChange={(v) => run(() => setServerFeature({ guildId, feature, enabled: v }))} />
    </label>
  );
}

function FeatureSwitch({ guildId, feature, enabled }: { guildId: string; feature: GuildFeatureKey; enabled: boolean }) {
  const { run, pending } = useAction();
  const f = GUILD_FEATURES[feature];
  return (
    <label className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="block text-sm">{f.label}</span>
        <span className="block text-xs text-muted-foreground">{f.description}</span>
      </span>
      <Switch checked={enabled} disabled={pending} aria-label={tt("{0} für diesen Server freischalten", f.label)} onCheckedChange={(v) => run(() => setServerFeature({ guildId, feature, enabled: v }))} />
    </label>
  );
}
