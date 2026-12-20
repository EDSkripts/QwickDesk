import { requireUser } from "@/lib/auth/dal";
import { lockedModules } from "@/lib/server/features";
import { ModuleLockGate } from "@/components/common/module-lock";

const ROUTES = { suggestions: { prefix: "/community/suggestions", label: "Vorschläge" }, reviews: { prefix: "/community/reviews", label: "Bewertungen" } } as const;

/** Vorschläge und Bewertungen sind sperrbare Module – ohne Freischaltung steht dort „In Arbeit“. */
export default async function CommunityLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const locked = await lockedModules(user.tenant?.guildId);
  return <ModuleLockGate locked={(["suggestions", "reviews"] as const).filter((k) => locked.includes(k)).map((k) => ROUTES[k])}>{children}</ModuleLockGate>;
}
