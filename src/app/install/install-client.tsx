"use client";

import Link from "next/link";
import { t as tt } from "@/lib/i18n";
import { useSyncExternalStore } from "react";
import { Download, Share, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_PLATFORMS, type AppPlatform } from "@/lib/app-platforms";

type Available = Partial<Record<string, { version: string; size: number }>>;
type Device = "android" | "ios" | "other";

const noop = () => () => {};
function detect(): Device {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="grid gap-2.5 text-sm text-muted-foreground">
      {items.map((t, i) => (
        <li key={i} className="flex gap-2.5">
          <span className="nx-num mt-px grid size-5 shrink-0 place-items-center rounded-full border text-[11px]">{i + 1}</span>
          <span>{t}</span>
        </li>
      ))}
    </ol>
  );
}

function DownloadButton({ platform, token, info }: { platform: AppPlatform; token: string; info: { version: string; size: number } }) {
  return (
    <Button asChild size="lg" className="w-full">
      {/* <a> statt <Link>: Datei-Download über eine Route */}
      <a href={`/api/app-downloads/${platform}?t=${encodeURIComponent(token)}`}>
        <Download /> {APP_PLATFORMS[platform].label}{tt("-App laden ·")} {info.version} · {mb(info.size)}
      </a>
    </Button>
  );
}

export function InstallClient({ token, available }: { token: string; available: Available }) {
  const device = useSyncExternalStore(noop, detect, () => null);
  if (!device) return <div className="h-40" />;

  if (device === "ios") {
    return (
      <div className="grid gap-6">
        <Steps
          items={[
            <>{tt("Diese Seite in")} <strong className="text-foreground">Safari</strong> {tt("öffnen (andere Browser auf dem iPhone können keine Apps hinzufügen).")}</>,
            <>{tt("Auf")} <Share className="inline size-3.5 align-[-2px]" /> <strong className="text-foreground">{tt("Teilen")}</strong> {tt("tippen.")}</>,
            <><SquarePlus className="inline size-3.5 align-[-2px]" /> <strong className="text-foreground">{tt("Zum Home-Bildschirm")}</strong> {tt("wählen und bestätigen.")}</>,
            tt("Die App „QwickDesk“ öffnen und mit deinem Konto anmelden."),
          ]}
        />
        <p className="rounded-lg border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
          {tt("Tipp: Zuerst unten „Anmelden“ öffnen und dann zum Home-Bildschirm hinzufügen – so startet die App direkt im Dashboard.")}
        </p>
        <Button asChild size="lg" variant="outline" className="w-full">
          <Link href="/login">{tt("Anmelden")}</Link>
        </Button>
      </div>
    );
  }

  if (device === "android") {
    const info = available.android;
    return (
      <div className="grid gap-6">
        {info ? (
          <>
            <DownloadButton platform="android" token={token} info={info} />
            <Steps
              items={[
                tt("Download abwarten und die Datei öffnen (Benachrichtigung oder Ordner „Downloads“)."),
                tt("Beim ersten Mal „Installation aus dieser Quelle zulassen“ bestätigen."),
                tt("„Installieren“ tippen, App öffnen und mit deinem Konto anmelden."),
              ]}
            />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{tt("Die Android-App wurde noch nicht hochgeladen. Bis dahin kannst du das Dashboard im Browser nutzen.")}</p>
        )}
        <Button asChild size="lg" variant="outline" className="w-full">
          <Link href="/login">{tt("Stattdessen im Browser anmelden")}</Link>
        </Button>
      </div>
    );
  }

  // Computer o. Ä.: alle vorhandenen Dateien anbieten
  const list = (Object.keys(APP_PLATFORMS) as AppPlatform[]).filter((p) => available[p]);
  return (
    <div className="grid gap-3">
      {list.length === 0 && <p className="text-sm text-muted-foreground">{tt("Es wurden noch keine App-Dateien hochgeladen.")}</p>}
      {list.map((p) => (
        <DownloadButton key={p} platform={p} token={token} info={available[p]!} />
      ))}
      <Button asChild size="lg" variant="outline" className="mt-3 w-full">
        <Link href="/login">{tt("Zum Login")}</Link>
      </Button>
    </div>
  );
}
