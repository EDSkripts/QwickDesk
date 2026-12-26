"use client";

import { FormRow } from "@/components/common/form";
import { t } from "@/lib/i18n";
import { EmptyState, Panel, Pill } from "@/components/common/page";
import { fmtRelative } from "@/lib/format";
import type { ModuleConfig } from "@/lib/bot/modules";
import { ChannelSelect, NumberField, SaveBar, TemplateField, useModuleConfig, type Channel, type DRole } from "../ui";

type Cfg = ModuleConfig<"invites">;
type Row = { id: string; tag: string; total: number; left: number; fake: number; net: number };
type Recent = { id: string; memberTag: string; inviterTag: string | null; code: string | null; fake: boolean; left: boolean; joinedAt: string };

export function InvitesEditor({ initial, channels, leaderboard, recent }: { initial: Cfg; channels: Channel[]; roles: DRole[]; leaderboard: Row[]; recent: Recent[] }) {
  const { cfg, set, save, pending, dirty, publish, publishing, publishHint } = useModuleConfig<Cfg>("invites", initial);
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <Panel title={t("Rangliste")} description={t("Netto = Einladungen − verlassen − Fake-Konten. In Discord: /invites")}>
        {leaderboard.length === 0 ? <EmptyState title={t("Noch keine Daten")} description={t("Sobald Mitglieder über Einladungen beitreten, erscheint hier die Rangliste.")} /> : (
          <ol className="space-y-1.5">
            {leaderboard.map((r, i) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm odd:bg-white/[0.02]">
                <span className="flex items-center gap-3"><span className="nx-num w-6 text-right text-muted-foreground">{i + 1}.</span>{["🥇", "🥈", "🥉"][i] ?? ""} {r.tag}</span>
                <span className="nx-num text-xs text-muted-foreground"><b className="text-sm text-foreground">{r.net}</b> {t("netto ·")} {r.total} {t("gesamt ·")} {r.left} {t("verlassen ·")} {r.fake} fake</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
      <Panel title={t("Letzte Beitritte")}>
        {recent.length === 0 ? <p className="text-sm text-muted-foreground">{t("Noch keine Beitritte erfasst.")}</p> : (
          <ul className="space-y-2 text-sm">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>{r.memberTag} <span className="text-muted-foreground">← {r.inviterTag ?? t("unbekannt")}{r.code ? ` (${r.code})` : ""}</span></span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">{r.fake && <Pill tone="warning">{t("neues Konto")}</Pill>}{r.left && <Pill>{t("verlassen")}</Pill>}{fmtRelative(new Date(r.joinedAt))}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title={t("Einstellungen")} className="xl:col-span-2">
        <div className="grid gap-4 lg:grid-cols-2">
          <FormRow label={t("Log-Kanal für Beitritte")}><ChannelSelect value={cfg.logChannelId} onChange={(v) => set({ logChannelId: v })} channels={channels} /></FormRow>
          <NumberField label={t("Als „Fake“ zählen, wenn das Konto jünger ist als")} suffix={t("Tage")} hint="0 = aus" value={cfg.fakeAccountDays} min={0} max={365} onChange={(v) => set({ fakeAccountDays: v })} />
          <div className="lg:col-span-2"><TemplateField label={t("Nachricht im Log-Kanal")} value={cfg.message} onChange={(v) => set({ message: v })} vars={["user", "inviter", "invites", "code"]} max={500} /></div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{t("Der Bot benötigt dafür die Berechtigung „Server verwalten“, um Einladungen auslesen zu können.")}</p>
        <SaveBar onSave={save} pending={pending} dirty={dirty} onPublish={publish} publishing={publishing} hint={publishHint} />
      </Panel>
    </div>
  );
}
