import Link from "next/link";
import { t } from "@/lib/i18n";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCurrentUser, homePath } from "@/lib/auth/dal";

export default async function ForbiddenPage() {
  const user = await getCurrentUser();
  const home = user ? homePath(user) : "/login";
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="grid size-12 place-items-center rounded-2xl border bg-card">
        <ShieldX className="size-5 text-muted-foreground" />
      </span>
      <h1 className="text-2xl font-semibold">{t("Kein Zugriff")}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        {t("Für diesen Bereich fehlt dir die nötige Berechtigung. Wende dich bei Bedarf an die Teamleitung.")}
      </p>
      <Button asChild variant="outline" className="rounded-full">
        <Link href={home}>{home === "/servers" ? t("Zu meinen Servern") : home === "/login" ? t("Zur Anmeldung") : t("Zum Dashboard")}</Link>
      </Button>
    </main>
  );
}
