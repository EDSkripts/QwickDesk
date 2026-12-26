import Link from "next/link";
import { t } from "@/lib/i18n";
import { Wrench } from "lucide-react";
import { fmtMaintenanceRange, maintenancePhase, servicesText, type Maintenance } from "@/lib/status/maintenance";
import { cn } from "@/lib/utils";

/** Hinweisleiste für eine geplante oder laufende Wartung (Dashboard und Startseite). */
export function MaintenanceNotice({ m, className }: { m: Maintenance; className?: string }) {
  const active = maintenancePhase(m) === "active";
  return (
    <div className={cn("border-b px-4 py-2.5 text-sm", active ? "border-warning/30 bg-warning/10" : "border-brand/25 bg-brand/[0.07]", className)} role="status">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-3 gap-y-1">
        <Wrench className={cn("size-4 shrink-0", active ? "text-warning" : "text-brand")} />
        <span className="font-medium">{active ? t("Wartung läuft gerade:") : t("Geplante Wartung:")} {m.title}</span>
        <span className="text-muted-foreground">{fmtMaintenanceRange(m)} · {servicesText(m)}</span>
        <Link href="/status" className="ml-auto text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{t("Details auf der Statusseite")}</Link>
      </div>
    </div>
  );
}

/** Karte für die Statusseite. */
export function MaintenanceCard({ m }: { m: Maintenance }) {
  const active = maintenancePhase(m) === "active";
  return (
    <div className={cn("rounded-2xl border p-5", active ? "border-warning/30 bg-warning/[0.06]" : "border-white/10 bg-white/[0.02]")}>
      <div className="flex flex-wrap items-center gap-2">
        <Wrench className={cn("size-4", active ? "text-warning" : "text-brand")} />
        <p className="font-medium">{m.title}</p>
        <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", active ? "border-warning/30 text-warning" : "border-brand/30 text-brand")}>{active ? t("Läuft gerade") : t("Geplant")}</span>
      </div>
      <p className="mt-1.5 text-sm text-muted-foreground">{fmtMaintenanceRange(m)} {t("· Betroffen:")} {servicesText(m)}</p>
      {m.message && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground/80">{m.message}</p>}
    </div>
  );
}
