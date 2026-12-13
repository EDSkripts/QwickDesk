import type { Metadata } from "next";
import { requireUser, hasPerm } from "@/lib/auth/dal";
import { PageHeader } from "@/components/common/page";
import { listReleases } from "@/lib/server/app-downloads";
import { DownloadsClient } from "./downloads-client";

export const metadata: Metadata = { title: "Apps & Downloads" };

export default async function DownloadsPage() {
  const user = await requireUser();
  const releases = await listReleases();
  return (
    <>
      <PageHeader
        kicker="System"
        title="Apps & Downloads"
        description="Das Dashboard als App für Smartphone, Tablet und Computer. Alle Apps nutzen dasselbe Konto und dieselben Daten – Änderungen erscheinen überall in Echtzeit."
      />
      <DownloadsClient releases={releases} canManage={hasPerm(user, "settings.manage")} />
    </>
  );
}
