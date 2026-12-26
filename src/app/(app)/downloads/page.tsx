import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { requireUser, hasPerm } from "@/lib/auth/dal";
import { PageHeader } from "@/components/common/page";
import { listReleases } from "@/lib/server/app-downloads";
import { createInstallToken, INSTALL_TOKEN_TTL_S } from "@/lib/server/install-token";
import { DownloadsClient } from "./downloads-client";

export const metadata: Metadata = { title: "Apps & Downloads" };

/** Öffentliche Basis-URL: APP_URL, sonst aus der Anfrage (z. B. lokale Tests im WLAN) */
async function baseUrl() {
  if (process.env.APP_URL && !/localhost|127\.0\.0\.1/.test(process.env.APP_URL)) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function DownloadsPage() {
  const user = await requireUser();
  const releases = await listReleases();

  // QR-Code: signierter Installations-Link, 30 Min. gültig, nur für den App-Download
  const installUrl = `${await baseUrl()}/install?t=${encodeURIComponent(createInstallToken(user.id))}`;
  const qrSvg = await QRCode.toString(installUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } });

  return (
    <>
      <PageHeader
        kicker="System"
        title="Apps & Downloads"
        description={t("Das Dashboard als App für Smartphone, Tablet und Computer. Alle Apps nutzen dasselbe Konto und dieselben Daten – Änderungen erscheinen überall in Echtzeit.")}
      />
      <DownloadsClient
        releases={releases}
        canManage={hasPerm(user, "settings.manage")}
        qr={{ svg: qrSvg, url: installUrl, validMinutes: INSTALL_TOKEN_TTL_S / 60 }}
      />
    </>
  );
}
