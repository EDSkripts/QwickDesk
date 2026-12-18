"use client";

import { Button } from "@/components/ui/button";
import { useAction } from "@/components/common/use-action";
import { retryServerSetup } from "../actions";

export function RetrySetup({ guildId }: { guildId: string }) {
  const { run, pending } = useAction();
  return <Button size="sm" variant="outline" className="mt-3" disabled={pending} onClick={() => run(() => retryServerSetup({ guildId }))}>Erneut versuchen</Button>;
}
