"use client";

import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { useAction } from "@/components/common/use-action";
import { retryServerSetup } from "../actions";

export function RetrySetup({ guildId }: { guildId: string }) {
  const { run, pending } = useAction();
  return <Button size="sm" variant="outline" className="mt-3" disabled={pending} onClick={() => run(() => retryServerSetup({ guildId }))}>{t("Erneut versuchen")}</Button>;
}
