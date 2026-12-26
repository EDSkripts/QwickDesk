import { requireUser } from "@/lib/auth/dal";
import { t } from "@/lib/i18n";
import { lockedModules } from "@/lib/server/features";
import { ModuleInProgress } from "@/components/common/module-lock";

/** Bewerbungen sind ein Modul unter Discord – ohne Freischaltung für den Server steht hier „In Arbeit“. */
export default async function ApplicationsLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if ((await lockedModules(user.tenant?.guildId)).includes("applications")) return <ModuleInProgress label={t("Bewerbungen")} />;
  return <>{children}</>;
}
