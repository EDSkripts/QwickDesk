"use client";

import { usePathname } from "next/navigation";
import { t } from "@/lib/i18n";
import { Hammer } from "lucide-react";

export type LockedRoute = { prefix: string; label: string };

/** Hinweis „In Arbeit“ für ein Modul, das auf diesem Server noch nicht freigeschaltet ist. */
export function ModuleInProgress({ label }: { label: string }) {
  return (
    <div className="flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-card/30 px-6 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-2xl border border-warning/30 bg-warning/10">
        <Hammer className="size-6 text-warning" />
      </span>
      <span className="mt-5 rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-xs font-medium text-warning">{t("In Arbeit")}</span>
      <h2 className="mt-3 font-heading text-xl font-semibold tracking-tight">{label}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        {t("Dieses Modul ist für deinen Server noch nicht freigeschaltet. Wir arbeiten gerade daran und schalten es frei, sobald es bereit ist.")}
      </p>
    </div>
  );
}

/** Ersetzt den Seiteninhalt durch „In Arbeit“, wenn die aktuelle Seite zu einem gesperrten Modul gehört. */
export function ModuleLockGate({ locked, children }: { locked: LockedRoute[]; children: React.ReactNode }) {
  const pathname = usePathname();
  const hit = locked.find((r) => pathname === r.prefix || pathname.startsWith(r.prefix + "/"));
  return hit ? <ModuleInProgress label={hit.label} /> : <>{children}</>;
}
