import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/common/page";
import { OverallBanner, ServiceList } from "@/components/status/status-view";
import { requirePermission } from "@/lib/auth/dal";
import { currentTenant } from "@/lib/server/db";
import { loadStatusPage } from "@/lib/server/status-data";
import { SERVICES } from "@/lib/status/services";
import { StatusAdmin } from "./status-admin";

export const metadata: Metadata = { get title() { return t("Statusseite"); } };

export default async function StatusAdminPage() {
  await requirePermission("settings.manage");
  if (currentTenant()) {
    return (
      <>
        <PageHeader kicker="System" title={t("Statusseite")} />
        <Panel><p className="text-sm text-muted-foreground">{t("Die Statusseite gilt für die ganze Plattform und wird nur in der Hauptverwaltung gepflegt.")}</p></Panel>
      </>
    );
  }
  const data = await loadStatusPage(new Date(), 30);
  const incidents = [...data.open, ...data.recent].map((i) => ({
    id: i.id, title: i.title, impact: i.impact, phase: i.phase, auto: i.auto, services: i.services as string[],
    startedAt: i.startedAt.toISOString(), resolvedAt: i.resolvedAt?.toISOString() ?? null,
    updates: i.updates.map((u) => ({ id: u.id, phase: u.phase, message: u.message, createdAt: u.createdAt.toISOString() })),
  }));

  return (
    <>
      <PageHeader
        kicker="System"
        title={t("Statusseite")}
        description={t("Alle Dienste werden jede Minute automatisch geprüft. Hier meldest du Störungen und Wartungen, die öffentlich auf der Statusseite erscheinen.")}
        actions={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/status" target="_blank">{t("Öffentliche Seite")} <ExternalLink /></Link>
          </Button>
        }
      />
      <div className="space-y-6">
        <OverallBanner data={data} />
        <StatusAdmin incidents={incidents} services={SERVICES.map((s) => ({ key: s.key, label: s.label }))} />
        <ServiceList data={data} />
      </div>
    </>
  );
}
