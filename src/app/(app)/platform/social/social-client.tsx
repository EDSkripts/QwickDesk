"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { Check, Copy, ExternalLink, KeyRound, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel, Pill } from "@/components/common/page";
import { ConfirmDialogTrigger } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { fmtRelative } from "@/lib/format";
import { removeSocialApp, saveSocialApp } from "./actions";

export type AppState = {
  key: "twitch" | "tiktok" | "instagram";
  id: string;
  source: "panel" | "env" | null;
  updatedAt: string | null;
  redirectUri: string | null;
};

const INFO: Record<AppState["key"], { title: string; idLabel: string; secretLabel: string; console: string; consoleLabel: string; steps: string[]; review: string | null }> = {
  twitch: {
    title: "Twitch",
    get idLabel() { return t("Client-ID"); },
    get secretLabel() { return t("Client Secret"); },
    console: "https://dev.twitch.tv/console/apps",
    consoleLabel: "dev.twitch.tv → Applications",
    get steps() { return [
      t("Anwendung registrieren, Kategorie „Chat Bot“ oder „Website Integration“."),
      t("Als OAuth-Redirect reicht „http://localhost“ – QwickDesk meldet sich ohne Nutzer an."),
      t("Client-ID kopieren und „Neues Secret“ erzeugen."),
    ]; },
    review: null,
  },
  tiktok: {
    title: "TikTok",
    get idLabel() { return t("Client Key"); },
    get secretLabel() { return t("Client Secret"); },
    console: "https://developers.tiktok.com/apps",
    consoleLabel: "developers.tiktok.com → Apps",
    get steps() { return [
      t("App anlegen, Produkte „Login Kit“ und „Display API“ hinzufügen."),
      t("Scopes „user.info.basic“ und „video.list“ aktivieren."),
      t("Unten stehende Redirect-URI eintragen, App zur Prüfung einreichen."),
    ]; },
    get review() { return t("TikTok prüft die App, bevor fremde Konten sich verbinden können. Bis dahin funktioniert nur das eigene Testkonto."); },
  },
  instagram: {
    title: "Instagram",
    get idLabel() { return t("Instagram-App-ID"); },
    get secretLabel() { return t("Instagram-App-Geheimcode"); },
    console: "https://developers.facebook.com/apps",
    get consoleLabel() { return t("developers.facebook.com → Meine Apps"); },
    get steps() { return [
      t("App vom Typ „Business“ anlegen, Produkt „Instagram“ → „API-Einrichtung mit Instagram-Login“."),
      t("Unten stehende Redirect-URI unter „Instagram-Login für Unternehmen“ eintragen."),
      t("Berechtigung „instagram_business_basic“ zur App-Prüfung einreichen."),
    ]; },
    get review() { return t("Meta prüft die App (inkl. Datenschutzerklärung und Video). Bis dahin können sich nur eingetragene Tester verbinden. Nur Business- oder Creator-Konten werden unterstützt."); },
  },
};

export function SocialAppsAdmin({ apps }: { apps: AppState[] }) {
  return (
    <div className="grid gap-6 xl:grid-cols-3">
      {apps.map((a) => <AppCard key={a.key} app={a} />)}
    </div>
  );
}

function CopyField({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-md border border-border bg-muted/40 px-2 py-1.5 text-xs">{value}</code>
      <Button type="button" variant="ghost" size="icon" aria-label={t("Kopieren")} onClick={() => {
        navigator.clipboard.writeText(value).then(() => { setCopied(true); toast.success(t("Kopiert")); setTimeout(() => setCopied(false), 1500); }, () => toast.error(t("Kopieren nicht möglich")));
      }}>
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      </Button>
    </div>
  );
}

function AppCard({ app }: { app: AppState }) {
  const info = INFO[app.key];
  const { run, pending } = useAction();
  const [id, setId] = useState(app.source === "panel" ? app.id : "");
  const [secret, setSecret] = useState("");
  const stored = app.source === "panel";

  const status = app.source === "panel"
    ? <Pill tone="success" dot>{t("Eingerichtet")}</Pill>
    : app.source === "env"
      ? <Pill tone="brand" dot>{t("Aus der Server-Konfiguration")}</Pill>
      : <Pill tone="warning" dot>{t("Fehlt")}</Pill>;

  return (
    <Panel title={info.title} actions={status}>
      <div className="space-y-4">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
          {info.steps.map((s) => <li key={s}>{s}</li>)}
        </ol>
        <a href={info.console} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
          {info.consoleLabel} <ExternalLink className="size-3.5" />
        </a>
        {app.redirectUri && (
          <div className="space-y-1.5">
            <Label>{t("Redirect-URI (in der App eintragen)")}</Label>
            <CopyField value={app.redirectUri} />
          </div>
        )}
        {info.review && <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">{info.review}</p>}
        <form
          className="space-y-3 border-t border-border pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveSocialApp({ key: app.key, id, secret }), { onSuccess: () => setSecret("") });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor={`${app.key}-id`}>{info.idLabel}</Label>
            <Input id={`${app.key}-id`} value={id} onChange={(e) => setId(e.target.value)} maxLength={200} autoComplete="off" placeholder={app.source === "env" ? app.id : ""} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${app.key}-secret`}>{info.secretLabel}</Label>
            <Input id={`${app.key}-secret`} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} maxLength={500} autoComplete="new-password" placeholder={stored ? t("•••••••• (hinterlegt – nur zum Ersetzen ausfüllen)") : ""} required={!stored} />
            <p className="text-xs text-muted-foreground">{t("Wird verschlüsselt gespeichert und nie wieder angezeigt.")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={pending}><KeyRound className="size-4" /> {stored ? t("Aktualisieren") : t("Speichern")}</Button>
            {stored && (
              <ConfirmDialogTrigger title={t("{0}-Zugang entfernen?", info.title)} description={t("Feeds dieser Plattform werden danach nicht mehr abgerufen, bis wieder ein Zugang hinterlegt ist.")} confirmLabel={t("Entfernen")} pending={pending} onConfirm={() => run(() => removeSocialApp({ key: app.key }), { onSuccess: () => setId("") })}>
                <Button type="button" variant="ghost"><Trash2 className="size-4" /> {t("Entfernen")}</Button>
              </ConfirmDialogTrigger>
            )}
            {app.updatedAt && <span className="text-xs text-muted-foreground">{t("geändert")} {fmtRelative(new Date(app.updatedAt))}</span>}
          </div>
        </form>
      </div>
    </Panel>
  );
}
