"use client";

import { usePathname, useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import { useState } from "react";
import { RefreshCw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FormRow } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { Field, Panel, Pill, StatusPill } from "@/components/common/page";
import type { ActionResult } from "@/lib/auth/action";
import { retryReports, saveGeneral, savePrivacy, saveReportCategories, saveSecurity, sendTestReport } from "./actions";

type Props = {
  tab: string;
  general: { appName: string; organization: string; timezone: string; accentColor: string };
  security: { sessionHours: number; rememberDays: number; maxFailedLogins: number; lockMinutes: number };
  privacy: { applicationRetentionDays: number; ticketRetentionDays: number; auditRetentionDays: number; webhookRetentionDays: number };
  reports: {
    categories: { key: string; label: string; enabled: boolean }[];
    webhookConfigured: boolean;
    counts: Record<string, number>;
    recent: { id: string; status: string; attempts: number; lastError: string | null; createdAt: string; sentAt: string | null; summary: string; category: string }[];
  };
  system: { version: string; node: string; env: string; workerHeartbeat: string | null; workerOnline: boolean; smtp: boolean; oauth: boolean; appUrl: string };
};

const QUEUE_LABEL: Record<string, string> = { get PENDING() { return t("Wartend"); }, get PROCESSING() { return t("In Arbeit"); }, get SENT() { return t("Gesendet"); }, get FAILED() { return t("Fehlgeschlagen"); }, get DEAD() { return t("Aufgegeben"); }, get SKIPPED() { return t("Übersprungen"); } };

function SettingsForm({ action, children }: { action: (input: never) => Promise<ActionResult>; children: React.ReactNode }) {
  const { run, pending } = useAction();
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); run(() => action(formObject(new FormData(e.currentTarget)) as never)); }}>
      {children}
      <Button type="submit" disabled={pending}>{t("Speichern")}</Button>
    </form>
  );
}

export function SettingsTabs({ tab, general, security, privacy, reports, system }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { run, pending } = useAction();
  const [enabled, setEnabled] = useState(() => new Set(reports.categories.filter((c) => c.enabled).map((c) => c.key)));

  return (
    <Tabs value={tab} onValueChange={(v) => router.replace(`${pathname}?tab=${v}`, { scroll: false })}>
      <TabsList className="mb-5 flex-wrap">
        <TabsTrigger value="general">{t("Allgemein")}</TabsTrigger>
        <TabsTrigger value="security">{t("Sicherheit")}</TabsTrigger>
        <TabsTrigger value="privacy">{t("Datenschutz")}</TabsTrigger>
        <TabsTrigger value="reports">{t("Discord-Reports")}</TabsTrigger>
        <TabsTrigger value="system">System</TabsTrigger>
      </TabsList>

      <TabsContent value="general">
        <Panel title={t("Allgemein")} className="max-w-2xl">
          <SettingsForm action={saveGeneral}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label={t("Name der Anwendung")} htmlFor="appName"><Input id="appName" name="appName" defaultValue={general.appName} required maxLength={40} /></FormRow>
              <FormRow label={t("Organisation")} htmlFor="organization"><Input id="organization" name="organization" defaultValue={general.organization} required maxLength={80} /></FormRow>
              <FormRow label={t("Zeitzone")} htmlFor="timezone" hint="IANA-Format, z. B. Europe/Berlin"><Input id="timezone" name="timezone" defaultValue={general.timezone} required /></FormRow>
              <FormRow label={t("Akzentfarbe (Reports)")} htmlFor="accentColor"><Input id="accentColor" name="accentColor" type="color" defaultValue={general.accentColor} className="h-9 p-1" /></FormRow>
            </div>
          </SettingsForm>
        </Panel>
      </TabsContent>

      <TabsContent value="security">
        <Panel title={t("Anmeldung & Sitzungen")} description={t("Gilt für neue Anmeldungen.")} className="max-w-2xl">
          <SettingsForm action={saveSecurity}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label={t("Sitzungsdauer ohne „Angemeldet bleiben“ (Stunden)")} htmlFor="sessionHours"><Input id="sessionHours" name="sessionHours" type="number" min={1} max={72} defaultValue={security.sessionHours} /></FormRow>
              <FormRow label={t("„Angemeldet bleiben“ (Tage)")} htmlFor="rememberDays"><Input id="rememberDays" name="rememberDays" type="number" min={1} max={90} defaultValue={security.rememberDays} /></FormRow>
              <FormRow label={t("Fehlversuche bis zur Sperre")} htmlFor="maxFailedLogins"><Input id="maxFailedLogins" name="maxFailedLogins" type="number" min={3} max={20} defaultValue={security.maxFailedLogins} /></FormRow>
              <FormRow label={t("Sperrdauer (Minuten)")} htmlFor="lockMinutes"><Input id="lockMinutes" name="lockMinutes" type="number" min={1} max={1440} defaultValue={security.lockMinutes} /></FormRow>
            </div>
          </SettingsForm>
        </Panel>
      </TabsContent>

      <TabsContent value="privacy">
        <Panel title={t("Aufbewahrung & Löschfristen")} description={t("Der Worker setzt diese Fristen täglich automatisch um.")} className="max-w-2xl">
          <SettingsForm action={savePrivacy}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormRow label={t("Bewerbungen anonymisieren nach Entscheidung (Tage)")} htmlFor="applicationRetentionDays"><Input id="applicationRetentionDays" name="applicationRetentionDays" type="number" min={7} defaultValue={privacy.applicationRetentionDays} /></FormRow>
              <FormRow label={t("Archivierte Tickets löschen nach (Tage, 0 = nie)")} htmlFor="ticketRetentionDays"><Input id="ticketRetentionDays" name="ticketRetentionDays" type="number" min={0} defaultValue={privacy.ticketRetentionDays} /></FormRow>
              <FormRow label={t("Audit-Log aufbewahren (Tage)")} htmlFor="auditRetentionDays"><Input id="auditRetentionDays" name="auditRetentionDays" type="number" min={30} defaultValue={privacy.auditRetentionDays} /></FormRow>
              <FormRow label={t("Gesendete Reports aufbewahren (Tage)")} htmlFor="webhookRetentionDays"><Input id="webhookRetentionDays" name="webhookRetentionDays" type="number" min={1} defaultValue={privacy.webhookRetentionDays} /></FormRow>
            </div>
          </SettingsForm>
        </Panel>
      </TabsContent>

      <TabsContent value="reports" className="space-y-5">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Panel title={t("Report-Kategorien")} description={t("Welche Ereignisse automatisch als Embed an den Discord-Webhook gesendet werden.")}>
            <div className="grid gap-2 sm:grid-cols-2">
              {reports.categories.map((c) => (
                <label key={c.key} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm">
                  {c.label}
                  <Switch checked={enabled.has(c.key)} onCheckedChange={(v) => setEnabled((s) => { const n = new Set(s); if (v) n.add(c.key); else n.delete(c.key); return n; })} />
                </label>
              ))}
            </div>
            <Button className="mt-4" disabled={pending} onClick={() => run(() => saveReportCategories({ enabled: [...enabled] }))}>{t("Speichern")}</Button>
          </Panel>
          <Panel title="Webhook">
            <div className="space-y-4 text-sm">
              <Field label="DISCORD_WEBHOOK_URL">
                {reports.webhookConfigured ? <Pill tone="success" dot>{t("konfiguriert")}</Pill> : <Pill tone="warning" dot>{t("nicht gesetzt")}</Pill>}
              </Field>
              <p className="text-xs text-muted-foreground">{t("Die URL wird ausschließlich über die Umgebungsvariable gesetzt und nie im Dashboard angezeigt.")}</p>
              <div className="grid grid-cols-3 gap-2 text-center">
                {(["PENDING", "SENT", "DEAD"] as const).map((s) => (
                  <div key={s} className="rounded-lg border p-2">
                    <div className="nx-num text-lg font-semibold">{reports.counts[s] ?? 0}</div>
                    <div className="text-[11px] text-muted-foreground">{QUEUE_LABEL[s]}</div>
                  </div>
                ))}
              </div>
              <div className="grid gap-2">
                <Button variant="secondary" disabled={pending || !reports.webhookConfigured} onClick={() => run(() => sendTestReport({}))}><Send /> {t("Testbericht senden")}</Button>
                <Button variant="ghost" disabled={pending} onClick={() => run(() => retryReports({}))}><RefreshCw /> {t("Fehlgeschlagene erneut senden")}</Button>
              </div>
            </div>
          </Panel>
        </div>
        <Panel title={t("Report-Warteschlange")} description={t("Die letzten 25 Einträge")}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 pr-3 font-medium">{t("Ereignis")}</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">{t("Versuche")}</th><th className="py-2 pl-3 text-right font-medium">{t("Erstellt")}</th></tr></thead>
              <tbody>
                {reports.recent.map((r) => (
                  <tr key={r.id} className="border-b border-border/60 last:border-0">
                    <td className="max-w-[360px] py-2 pr-3"><div className="truncate">{r.summary}</div>{r.lastError && <div className="truncate text-xs text-destructive">{r.lastError}</div>}</td>
                    <td className="px-3 py-2"><StatusPill status={r.status} label={QUEUE_LABEL[r.status] ?? r.status} /></td>
                    <td className="nx-num px-3 py-2">{r.attempts}</td>
                    <td className="py-2 pl-3 text-right text-xs text-muted-foreground">{r.sentAt ?? r.createdAt}</td>
                  </tr>
                ))}
                {!reports.recent.length && <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">{t("Noch keine Reports.")}</td></tr>}
              </tbody>
            </table>
          </div>
        </Panel>
      </TabsContent>

      <TabsContent value="system">
        <Panel title={t("Systeminformationen")} className="max-w-2xl">
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <Field label="Version"><span className="nx-num">{system.version}</span></Field>
            <Field label={t("Umgebung")}><span>{system.env} · Node {system.node}</span></Field>
            <Field label="APP_URL"><span className="break-all">{system.appUrl}</span></Field>
            <Field label="Worker">{system.workerOnline ? <Pill tone="success" dot>{t("läuft ·")} {system.workerHeartbeat}</Pill> : <Pill tone="warning" dot>{system.workerHeartbeat ? `zuletzt ${system.workerHeartbeat}` : t("nicht gestartet")}</Pill>}</Field>
            <Field label="E-Mail-Versand (SMTP)">{system.smtp ? <Pill tone="success" dot>{t("konfiguriert")}</Pill> : <Pill dot>{t("nicht konfiguriert")}</Pill>}</Field>
            <Field label={t("Discord-Login (OAuth2)")}>{system.oauth ? <Pill tone="success" dot>{t("aktiv")}</Pill> : <Pill dot>{t("deaktiviert")}</Pill>}</Field>
          </div>
        </Panel>
      </TabsContent>
    </Tabs>
  );
}
