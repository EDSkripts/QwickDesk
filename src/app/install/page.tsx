import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { AuthShell } from "@/app/(auth)/auth-shell";
import { Button } from "@/components/ui/button";
import { isPlatform, listReleases } from "@/lib/server/app-downloads";
import { isWipPlatform } from "@/lib/app-platforms";
import { installTokenUser } from "@/lib/server/install-access";
import { InstallClient } from "./install-client";

export const metadata: Metadata = { get title() { return t("App installieren"); }, referrer: "no-referrer" };

/**
 * Ziel des QR-Codes von „Apps & Downloads“: Installation auf dem Handy ohne vorherige Anmeldung.
 * Der Link ist signiert, 30 Minuten gültig und erlaubt nur den App-Download – keine Dashboard-Daten.
 */
export default async function InstallPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).t;
  const token = typeof raw === "string" ? raw : null;
  const valid = !!(await installTokenUser(token));

  if (!valid) {
    return (
      <AuthShell title={t("Link abgelaufen")} subtitle={t("Dieser Installations-Link ist ungültig oder älter als 30 Minuten.")}>
        <p className="text-sm text-muted-foreground">
          {t("Öffne am Computer im Dashboard")} <strong className="text-foreground">System → Apps &amp; Downloads</strong> {t("und scanne den neuen QR-Code.")}
        </p>
        <Button asChild className="mt-6 w-full" size="lg">
          <Link href="/login">{t("Zum Login")}</Link>
        </Button>
      </AuthShell>
    );
  }

  const releases = await listReleases();
  const available = Object.fromEntries(
    Object.entries(releases)
      .filter(([p]) => isPlatform(p) && !isWipPlatform(p)) // Apps in Arbeit nicht anbieten
      .map(([p, r]) => [p, { version: r!.version, size: r!.size }]),
  );
  return (
    <AuthShell title={t("QwickDesk installieren")} subtitle={t("Das QwickDesk-Dashboard als App auf deinem Gerät.")}>
      <InstallClient token={token!} available={available} />
    </AuthShell>
  );
}
