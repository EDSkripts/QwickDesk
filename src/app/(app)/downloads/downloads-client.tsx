"use client";

import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { t as tt } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Copy, Download, Laptop, MonitorDown, QrCode, Share, Smartphone, SquarePlus, TabletSmartphone, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { useAction } from "@/components/common/use-action";
import { APP_PLATFORMS, IOS_WIP, isWipPlatform, type AppPlatform, type AppRelease } from "@/lib/app-platforms";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { deleteAppRelease } from "./actions";

type Releases = Partial<Record<AppPlatform, AppRelease>>;
type Device = AppPlatform | "ios" | null;
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const CHUNK = 8 * 1024 * 1024;

const HINTS: Record<AppPlatform, string[]> = {
  get android() { return [
    tt("APK herunterladen und öffnen."),
    tt("Beim ersten Mal „Installation aus dieser Quelle zulassen“ bestätigen."),
    tt("App öffnen und mit deinem Dashboard-Konto anmelden."),
  ]; },
  get windows() { return [tt("Installer herunterladen und starten."), tt("Erscheint „Der Computer wurde durch Windows geschützt“: „Weitere Informationen“ → „Trotzdem ausführen“."), tt("App startet automatisch, Anmeldung bleibt gespeichert.")]; },
  get macos() { return [tt("DMG öffnen und die App in „Programme“ ziehen."), tt("Beim ersten Start: Rechtsklick auf die App → „Öffnen“ (App ist nicht von Apple notariell beglaubigt).")]; },
  get linux() { return [tt("AppImage herunterladen."), tt("Ausführbar machen (Eigenschaften → „Als Programm ausführen“) und starten.")]; },
};

const ICONS: Record<AppPlatform, typeof Smartphone> = { android: Smartphone, windows: MonitorDown, macos: Laptop, linux: Laptop };

function detectDevice(): Device {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Windows/i.test(ua)) return "windows";
  if (/Macintosh|Mac OS X/i.test(ua)) return "macos";
  if (/Linux/i.test(ua)) return "linux";
  return null;
}

const noopSubscribe = () => () => {};
/** installierte PWA oder eine der nativen Hüllen (User-Agent-Kennung „NexoraApp“) */
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || /NexoraApp/.test(navigator.userAgent);

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

type Qr = { svg: string; url: string; validMinutes: number };

export function DownloadsClient({ releases, canManage, qr }: { releases: Releases; canManage: boolean; qr: Qr }) {
  // Gerät erst im Browser bestimmen (Server rendert neutral)
  const device = useSyncExternalStore(noopSubscribe, detectDevice, () => null);
  const standalone = useSyncExternalStore(noopSubscribe, isStandalone, () => false);
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  // Karte für das aktuelle Gerät zuerst; Browser-Installation entfällt, wenn schon als App geöffnet
  const cards: { key: string; recommended: boolean; node: React.ReactNode }[] = [
    { key: "ios", recommended: !IOS_WIP && device === "ios", node: <IosCard recommended={!IOS_WIP && device === "ios"} /> },
    ...(standalone ? [] : [{ key: "pwa", recommended: false, node: <PwaCard prompt={installPrompt} onInstalled={() => setInstallPrompt(null)} /> }]),
    ...(["android", "windows", "macos", "linux"] as AppPlatform[]).map((p) => ({
      key: p,
      recommended: !isWipPlatform(p) && device === p,
      node: <ReleaseCard platform={p} release={releases[p]} recommended={!isWipPlatform(p) && device === p} canManage={canManage} />,
    })),
  ].sort((a, b) => Number(b.recommended) - Number(a.recommended) || Number(isWipKey(a.key)) - Number(isWipKey(b.key)));

  return (
    <div className="grid gap-5">
      {standalone && (
        <div className="nx-card flex items-center gap-3 p-4 text-sm">
          <Check className="size-4 text-success" /> {tt("Du nutzt das Dashboard bereits als App.")}
        </div>
      )}

      {/* Am Computer: QR-Code für die Handy-Installation (auf dem Handy selbst überflüssig) */}
      {/* Handy-Apps sind noch in Arbeit – QR-Code erst anzeigen, wenn eine davon verfügbar ist */}
      {device !== "android" && device !== "ios" && !(isWipPlatform("android") && IOS_WIP) && <QrCard qr={qr} hasAndroid={!!releases.android} />}

      <div className="grid gap-5 md:grid-cols-2">
        {cards.map((c) => (
          <Fragment key={c.key}>{c.node}</Fragment>
        ))}
      </div>

      <section className="nx-card p-5 text-sm text-muted-foreground">
        <h2 className="mb-2 text-[15px] font-medium text-foreground">{tt("Sicherheit & Synchronisierung")}</h2>
        <ul className="grid list-disc gap-1.5 pl-5">
          <li>{tt("Alle Apps verbinden sich ausschließlich verschlüsselt (HTTPS) mit diesem Dashboard – es gibt keine zweite Datenbank.")}</li>
          <li>{tt("Anmeldung, Rollen und Rechte sind identisch mit der Weboberfläche; Sitzungen lassen sich unter „Profil“ einzeln beenden.")}</li>
          <li>{tt("Ohne Internet bleiben Aktionen in der Warteschlange und werden automatisch gesendet, sobald die Verbindung zurück ist.")}</li>
          <li>{tt("Prüfe heruntergeladene Dateien bei Bedarf über die angezeigte SHA-256-Prüfsumme.")}</li>
        </ul>
      </section>
    </div>
  );
}

function QrCard({ qr, hasAndroid }: { qr: Qr; hasAndroid: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="nx-card flex flex-col items-center gap-6 p-5 sm:flex-row sm:items-center">
      {/* SVG stammt aus der qrcode-Bibliothek (serverseitig aus einer eigenen URL erzeugt, kein Fremdinhalt) */}
      <div
        role="img"
        aria-label={tt("QR-Code zur App-Installation")}
        className="shrink-0 overflow-hidden rounded-xl bg-white p-2 [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
        style={{ width: 176, height: 176 }}
        dangerouslySetInnerHTML={{ __html: qr.svg }}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <QrCode className="size-4 text-muted-foreground" />
          <h2 className="text-[15px] font-medium">{tt("Mit dem Handy scannen")}</h2>
        </div>
        <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
          {tt("Kamera auf den Code richten und den Link öffnen.")} <strong className="text-foreground">Android</strong>{" "}
          {hasAndroid ? tt("lädt die App direkt herunter") : tt("zeigt die Installation, sobald die APK hochgeladen ist")},{" "}
          <strong className="text-foreground">iPhone/iPad</strong> {tt("zeigt die Schritte für den Home-Bildschirm. Auf dem Handy ist dafür keine Anmeldung nötig.")}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          {tt("Persönlicher Link,")} {qr.validMinutes} {tt("Minuten gültig, nur für die App-Installation – nicht weitergeben.")}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={async () => {
            await navigator.clipboard.writeText(qr.url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check /> : <Copy />} {tt("Link kopieren")}
        </Button>
      </div>
    </section>
  );
}

function CardShell({ icon: Icon, title, subtitle, recommended, wip, children, actions, footer }: {
  icon: typeof Smartphone; title: string; subtitle: string; recommended?: boolean; wip?: boolean; children?: React.ReactNode; actions?: React.ReactNode; footer?: React.ReactNode;
}) {
  return (
    <section aria-disabled={wip || undefined} className={cn("nx-card flex flex-col p-5", recommended && "ring-1 ring-brand/50", wip && "opacity-60")}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border bg-secondary/60">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-medium">{title}</h2>
            {recommended && <Badge variant="secondary">{tt("Für dieses Gerät")}</Badge>}
            {wip && <Badge variant="outline" className="border-amber-400/40 text-amber-300">{tt("In Arbeit")}</Badge>}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      <div className="mt-4 flex-1 text-sm">{children}</div>
      {actions && <div className="mt-4 flex flex-wrap items-center gap-2">{actions}</div>}
      {footer}
    </section>
  );
}

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="grid gap-1.5 text-muted-foreground">
      {items.map((t, i) => (
        <li key={i} className="flex gap-2.5">
          <span className="nx-num mt-px grid size-5 shrink-0 place-items-center rounded-full border text-[11px]">{i + 1}</span>
          <span>{t}</span>
        </li>
      ))}
    </ol>
  );
}

function IosCard({ recommended }: { recommended: boolean }) {
  if (IOS_WIP) return <WipCard icon={TabletSmartphone} title="iPhone & iPad" />;
  return (
    <CardShell icon={TabletSmartphone} title="iPhone & iPad" subtitle={tt("Als App auf dem Home-Bildschirm – ohne App Store")} recommended={recommended}>
      <Steps
        items={[
          <>{tt("Diese Seite in")} <strong className="text-foreground">Safari</strong> {tt("öffnen.")}</>,
          <>{tt("Auf")} <Share className="inline size-3.5 align-[-2px]" /> <strong className="text-foreground">{tt("Teilen")}</strong> {tt("tippen.")}</>,
          <><SquarePlus className="inline size-3.5 align-[-2px]" /> <strong className="text-foreground">{tt("Zum Home-Bildschirm")}</strong> {tt("wählen und bestätigen.")}</>,
          tt("Die App startet im Vollbild, bleibt angemeldet und erhält Änderungen in Echtzeit."),
        ]}
      />
    </CardShell>
  );
}

function PwaCard({ prompt, onInstalled }: { prompt: InstallPrompt | null; onInstalled: () => void }) {
  return (
    <CardShell
      icon={Download}
      title={tt("Direkt aus dem Browser installieren")}
      subtitle="Chrome, Edge, Samsung Internet · Windows, macOS, Android, ChromeOS"
      actions={
        prompt ? (
          <Button
            onClick={async () => {
              await prompt.prompt();
              const { outcome } = await prompt.userChoice;
              if (outcome === "accepted") {
                toast.success(tt("App wird installiert"));
                onInstalled();
              }
            }}
          >
            <Download /> {tt("Jetzt installieren")}
          </Button>
        ) : undefined
      }
    >
      <p className="text-muted-foreground">
        {tt("Kleinste Variante ohne Download-Datei: Das Dashboard wird als eigenes Fenster mit Symbol installiert und aktualisiert sich automatisch.")}
        {!prompt && tt(" Ist kein Knopf sichtbar, im Browser-Menü „App installieren“ bzw. „Als App installieren“ wählen.")}
      </p>
    </CardShell>
  );
}

const isWipKey = (key: string) => (key === "ios" ? IOS_WIP : key in APP_PLATFORMS && isWipPlatform(key as AppPlatform));

/** Platzhalter für Apps, die noch entwickelt werden – nicht auswählbar */
function WipCard({ icon, title }: { icon: typeof Smartphone; title: string }) {
  return (
    <CardShell icon={icon} title={title} subtitle={tt("Wird gerade entwickelt")} wip actions={<Button disabled variant="secondary"><Download /> {tt("In Arbeit")}</Button>}>
      <p className="text-muted-foreground">{tt("Diese App ist noch in Arbeit und kann noch nicht installiert werden. Bis dahin funktioniert alles im Browser.")}</p>
    </CardShell>
  );
}

function ReleaseCard({ platform, release, recommended, canManage }: { platform: AppPlatform; release?: AppRelease; recommended: boolean; canManage: boolean }) {
  const def = APP_PLATFORMS[platform];
  // Hooks immer vor dem frühen Return aufrufen (Regel der React-Hooks)
  const { run, pending } = useAction();
  const [copied, setCopied] = useState(false);
  if (def.wip) return <WipCard icon={ICONS[platform]} title={tt("{0}-App", def.label)} />;
  return (
    <CardShell
      icon={ICONS[platform]}
      title={tt("{0}-App", def.label)}
      subtitle={release ? `Version ${release.version} · ${mb(release.size)} · ${fmtDateTime(release.uploadedAt)}` : tt("{0} · noch nicht bereitgestellt", def.fileLabel)}
      recommended={recommended}
      footer={canManage ? <UploadForm platform={platform} /> : undefined}
      actions={
        <>
          {release ? (
            <Button asChild>
              {/* <a> statt <Link>: Datei-Download über eine Route */}
              <a href={`/api/app-downloads/${platform}`} download={release.filename}>
                <Download /> {tt("Herunterladen")}
              </a>
            </Button>
          ) : (
            <Button disabled variant="secondary">
              <Download /> {tt("Noch nicht verfügbar")}
            </Button>
          )}
          {canManage && release && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={tt("Datei entfernen")}
              disabled={pending}
              onClick={() => {
                if (confirm(tt("{0}-App {1} wirklich entfernen?", def.label, release.version))) run(() => deleteAppRelease({ platform }));
              }}
            >
              <Trash2 />
            </Button>
          )}
        </>
      }
    >
      <Steps items={HINTS[platform]} />
      {release && (
        <button
          type="button"
          className="mt-3 flex max-w-full items-center gap-1.5 text-left font-mono text-[11px] text-muted-foreground hover:text-foreground"
          title="SHA-256 kopieren"
          onClick={async () => {
            await navigator.clipboard.writeText(release.sha256);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check className="size-3 shrink-0" /> : <Copy className="size-3 shrink-0" />}
          <span className="truncate">SHA-256 {release.sha256}</span>
        </button>
      )}

    </CardShell>
  );
}

function UploadForm({ platform }: { platform: AppPlatform }) {
  const def = APP_PLATFORMS[platform];
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState("");
  const [progress, setProgress] = useState<number | null>(null);

  async function upload(file: File) {
    if (!version.trim()) return toast.error(tt("Bitte zuerst eine Version angeben (z. B. 1.0.0)."));
    const total = Math.max(1, Math.ceil(file.size / CHUNK));
    let uploadId = "";
    setProgress(0);
    try {
      for (let i = 0; i < total; i++) {
        const res = await fetch("/api/app-downloads/upload", {
          method: "POST",
          headers: {
            "x-platform": platform,
            "x-filename": encodeURIComponent(file.name),
            "x-version": version.trim(),
            "x-chunk-index": String(i),
            "x-chunk-total": String(total),
            ...(uploadId ? { "x-upload-id": uploadId } : {}),
            "content-type": "application/octet-stream",
          },
          body: file.slice(i * CHUNK, (i + 1) * CHUNK),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; uploadId?: string };
        if (!res.ok) throw new Error(data.error ?? tt("Upload fehlgeschlagen ({0})", res.status));
        if (data.uploadId) uploadId = data.uploadId;
        setProgress(Math.round(((i + 1) / total) * 100));
      }
      toast.success(tt("{0}-App {1} bereitgestellt", def.label, version.trim()));
      setVersion("");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tt("Upload fehlgeschlagen"));
    } finally {
      setProgress(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="mt-4 border-t pt-4">
      <p className="mb-2 text-xs text-muted-foreground">{tt("Neue Version hochladen (nur Administration)")}</p>
      <div className="flex gap-2">
        <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder={tt("Version, z. B. 1.0.0")} className="h-8 max-w-40" disabled={progress !== null} />
        <input ref={fileRef} type="file" accept={def.ext} hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button variant="outline" disabled={progress !== null} onClick={() => fileRef.current?.click()}>
          <Upload /> {def.ext}{tt("-Datei wählen")}
        </Button>
      </div>
      {progress !== null && <Progress value={progress} className="mt-3" />}
    </div>
  );
}
