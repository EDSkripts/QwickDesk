"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { ChevronRight } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/components/common/use-action";
import { cn } from "@/lib/utils";
import type { ModuleKey } from "@/lib/bot/modules";
import { toggleModule } from "./actions";
import { BotIcon } from "./bot-nav";

export function ModuleCard({ moduleKey, href, icon, label, description, enabled, status, locked }: {
  moduleKey?: ModuleKey; href: string; icon: string; label: string; description: string; enabled?: boolean; status?: string; locked?: boolean;
}) {
  const { run, pending } = useAction();
  return (
    <div className={cn("group relative flex flex-col rounded-xl border bg-card/40 p-4 transition-colors hover:border-white/15", enabled && "border-success/25", locked && "opacity-70")}>
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-9 place-items-center rounded-lg border bg-white/[0.03]"><BotIcon name={icon} className="size-4.5 text-brand" /></span>
        {locked ? (
          <span className="rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">{t("In Arbeit")}</span>
        ) : moduleKey ? (
          <span className="relative z-10"><Switch aria-label={`${label} ${enabled ? "deaktivieren" : "aktivieren"}`} checked={!!enabled} disabled={pending} onCheckedChange={(v) => run(() => toggleModule({ key: moduleKey, enabled: v }))} /></span>
        ) : (
          <span className="text-xs text-muted-foreground">{status}</span>
        )}
      </div>
      <Link href={href} className="mt-3 flex-1 after:absolute after:inset-0 after:rounded-xl">
        <div className="text-sm font-medium">{label}</div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </Link>
      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>{locked ? t("Noch nicht freigeschaltet") : moduleKey ? (enabled ? t("Aktiv") : t("Inaktiv")) : t("Kernfunktion")}</span>
        {!locked && <span className="flex items-center gap-0.5 group-hover:text-foreground">{t("Konfigurieren")} <ChevronRight className="size-3.5" /></span>}
      </div>
    </div>
  );
}
