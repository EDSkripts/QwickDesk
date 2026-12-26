"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { LayoutDashboard, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { enterServer } from "./actions";

/**
 * „Verwalten“: wählt den Server im Dashboard. Beim ersten Mal wird seine eigene Datenbank eingerichtet –
 * bis das fertig ist, fragt der Knopf alle 3 Sekunden nach.
 */
export function ManageButton({ guildId, size = "sm", label = t("Verwalten") }: { guildId: string; size?: "sm" | "default"; label?: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "setup">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  async function go(): Promise<void> {
    setState((s) => (s === "setup" ? s : "busy"));
    const res = await enterServer({ guildId });
    if (!res.ok) { setState("idle"); toast.error(res.error); return; }
    if ((res.data as { ready?: boolean } | undefined)?.ready) { router.push("/dashboard"); router.refresh(); return; }
    setState("setup");
    timer.current = setTimeout(() => void go(), 3000);
  }

  return (
    <Button size={size} onClick={go} disabled={state !== "idle"}>
      {state === "idle" ? <LayoutDashboard /> : <Loader2 className="animate-spin" />}
      {state === "setup" ? t("Wird eingerichtet …") : label}
    </Button>
  );
}
