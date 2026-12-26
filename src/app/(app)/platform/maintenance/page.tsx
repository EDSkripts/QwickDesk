import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { isPlatformAdmin } from "@/lib/server/features";
import { loadMaintenances } from "@/lib/server/maintenance";
import { maintenancePhase } from "@/lib/status/maintenance";
import { SERVICES } from "@/lib/status/services";
import { nowMs } from "@/lib/time";
import { PageHeader } from "@/components/common/page";
import { MaintenanceAdmin } from "./maintenance-client";

export const metadata: Metadata = { get title() { return t("Wartungsarbeiten"); } };
export const dynamic = "force-dynamic";

export default async function MaintenancePage() {
  const user = await requireUser();
  if (!(await isPlatformAdmin(user.id))) notFound();
  const list = await loadMaintenances();
  const now = nowMs();
  return (
    <>
      <PageHeader
        kicker={t("QwickDesk-Team")}
        title={t("Wartungsarbeiten")}
        description={t("Geplante Wartungen ankündigen. Sie erscheinen auf der Statusseite, als Hinweis im Dashboard und auf der Startseite (ab 72 Stunden vorher) und im Discord-Kanal für Wartungsarbeiten.")}
      />
      <MaintenanceAdmin
        services={SERVICES.map((s) => ({ key: s.key, label: s.label }))}
        items={list.map((m) => ({ ...m, phase: maintenancePhase(m, now) }))}
      />
    </>
  );
}
