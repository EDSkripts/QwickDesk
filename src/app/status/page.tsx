import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { LanguageSwitch } from "@/components/common/language-switch";
import { Logo } from "@/components/brand/logo";
import { AutoRefresh } from "@/components/status/auto-refresh";
import { BarLegend, IncidentCard, IncidentHistory, OverallBanner, ServiceList } from "@/components/status/status-view";
import { markRequestTenant } from "@/lib/server/db";
import { loadStatusPage } from "@/lib/server/status-data";
import { loadMaintenances } from "@/lib/server/maintenance";
import { openMaintenances } from "@/lib/status/maintenance";
import { MaintenanceCard } from "@/components/status/maintenance-notice";

export const metadata: Metadata = { title: "Status", get description() { return t("Aktueller Status aller QwickDesk-Dienste und Störungsverlauf"); } };
export const dynamic = "force-dynamic";

/** Öffentliche Statusseite: alle Dienste, aktuelle Störungen und Verlauf der letzten 14 Tage. */
export default async function StatusPage() {
  markRequestTenant(null); // öffentlich: immer Hauptdatenbank
  const [data, maintenances] = await Promise.all([loadStatusPage(), loadMaintenances().then((l) => openMaintenances(l)).catch(() => [])]);

  return (
    <main className="relative min-h-svh overflow-hidden bg-black">
      <AutoRefresh seconds={60} />
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-[480px] w-[1000px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(59_130_246/0.10),transparent)]" />
      <header className="relative z-10 mx-auto flex w-full max-w-4xl items-center justify-between px-5 pt-6">
        <Link href="/" aria-label={t("Zur Startseite")}><Logo tagline="status" /></Link>
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <Link href="/login" className="rounded-full border border-white/10 px-4 py-2 text-sm text-foreground/90 transition-colors hover:border-white/30 hover:text-foreground">
          {t("Zum Dashboard")}
        </Link>
        </div>
      </header>

      <div className="relative z-10 mx-auto w-full max-w-4xl space-y-10 px-5 pb-20 pt-10">
        <OverallBanner data={data} />

        {data.open.length > 0 && (
          <section className="space-y-3">
            <h2 className="mv-label">{t("Aktuelle Störungen")}</h2>
            {data.open.map((i) => <IncidentCard key={i.id} incident={i} />)}
          </section>
        )}

        {maintenances.length > 0 && (
          <section className="space-y-3">
            <h2 className="mv-label">{t("Wartungsarbeiten")}</h2>
            {maintenances.map((m) => <MaintenanceCard key={m.id} m={m} />)}
          </section>
        )}

        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="mv-label">{t("Dienste")}</h2>
            <BarLegend />
          </div>
          <ServiceList data={data} />
        </section>

        <section className="space-y-4">
          <h2 className="mv-label">{t("Störungsverlauf")}</h2>
          <IncidentHistory data={data} />
        </section>
      </div>

      <footer className="relative z-10 pb-8 text-center text-xs text-muted-foreground/60">
        © {new Date().getFullYear()} {t("QwickDesk · Die Seite aktualisiert sich jede Minute.")}
      </footer>
    </main>
  );
}
