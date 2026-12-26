import { requireUser } from "@/lib/auth/dal";
import { t } from "@/lib/i18n";
import { lockedModules } from "@/lib/server/features";
import { ModuleLockGate } from "@/components/common/module-lock";

const ROUTES = { suggestions: { prefix: "/community/suggestions", get label() { return t("Vorschläge"); } }, reviews: { prefix: "/community/reviews", get label() { return t("Bewertungen"); } } } as const;

/** Vorschläge und Bewertungen sind sperrbare Module – ohne Freischaltung steht dort „In Arbeit“. */
export default async function CommunityLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const locked = await lockedModules(user.tenant?.guildId);
  return <ModuleLockGate locked={(["suggestions", "reviews"] as const).filter((k) => locked.includes(k)).map((k) => ROUTES[k])}>{children}</ModuleLockGate>;
}
