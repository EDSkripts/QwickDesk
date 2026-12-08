"use client";

import { useRouter } from "next/navigation";
import { useCallback, useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/auth/action";

/**
 * Führt eine Server Action aus, zeigt Erfolg/Fehler als Toast und aktualisiert die Seite.
 * Gibt das Ergebnis zurück, damit Dialoge sich bei Erfolg schließen können.
 */
export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = useCallback(
    <T,>(fn: () => Promise<ActionResult<T>>, opts?: { success?: string; refresh?: boolean; onSuccess?: (r: ActionResult<T>) => void }) =>
      new Promise<ActionResult<T>>((resolve) => {
        start(async () => {
          const res = await fn();
          if (res.ok) {
            const msg = res.message ?? opts?.success;
            if (msg) toast.success(msg);
            if (opts?.refresh !== false) router.refresh();
            opts?.onSuccess?.(res);
          } else {
            toast.error(res.error);
          }
          resolve(res);
        });
      }),
    [router],
  );
  return { run, pending };
}

/** FormData → Objekt (leere Strings werden zu undefined) */
export function formObject(fd: FormData) {
  const obj: Record<string, string | string[] | undefined> = {};
  for (const key of new Set(fd.keys())) {
    const all = fd.getAll(key).map(String);
    obj[key] = all.length > 1 ? all : all[0] === "" ? undefined : all[0];
  }
  return obj;
}
