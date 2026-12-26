"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Server } from "lucide-react";
import { Button } from "@/components/ui/button";
import { leaveServer } from "@/app/(app)/servers/actions";

/** Zeigt, welcher Discord-Server gerade verwaltet wird (eigene Datenbank), mit Wechsel-Knöpfen. */
export function ServerBar({ tenant }: { tenant: { guildId: string; name: string; icon: string | null } }) {
  const router = useRouter();
  return (
    <div className="mx-auto mt-3 flex w-full max-w-[1400px] items-center gap-3 px-4 sm:px-6 lg:px-8">
      <div className="nx-card flex w-full flex-wrap items-center gap-3 px-4 py-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {tenant.icon ? <img src={tenant.icon} alt="" className="size-7 rounded-lg" /> : <Server className="size-5 text-muted-foreground" />}
        <p className="min-w-0 flex-1 truncate text-sm">
          <span className="text-muted-foreground">{t("Du verwaltest")} </span><span className="font-medium">{tenant.name}</span>
        </p>
        <Button asChild size="sm" variant="ghost"><Link href="/servers"><ArrowLeftRight /> {t("Server wechseln")}</Link></Button>
        <Button size="sm" variant="outline" onClick={async () => { await leaveServer({}); router.push("/servers"); router.refresh(); }}>{t("Zum Hauptserver")}</Button>
      </div>
    </div>
  );
}
