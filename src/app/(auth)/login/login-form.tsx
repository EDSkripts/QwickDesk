"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { loginAction, type FormState } from "../actions";
import { FormMessage } from "../auth-shell";

export function LoginForm({ discordEnabled, initialError }: { discordEnabled: boolean; initialError?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, initialError ? { error: initialError } : undefined);

  return (
    <form action={action} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="identifier">{t("E-Mail oder Benutzername")}</Label>
        <Input id="identifier" name="identifier" autoComplete="username" required autoFocus className="h-10" />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">{t("Passwort")}</Label>
          <Link href="/forgot-password" className="text-xs text-muted-foreground transition-colors hover:text-foreground">
            {t("Passwort vergessen?")}
          </Link>
        </div>
        <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-10" />
      </div>
      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-muted-foreground">
        <Checkbox name="remember" />
        {t("Angemeldet bleiben")}
      </label>

      <FormMessage error={state?.error} />

      <Button type="submit" className="h-10 w-full rounded-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {t("Anmelden")}
      </Button>

      {discordEnabled && (
        <>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            {t("oder")}
            <span className="h-px flex-1 bg-border" />
          </div>
          <Button asChild variant="outline" className="h-10 w-full rounded-full">
            <a href="/api/auth/discord">
              <DiscordIcon />
              {t("Mit Discord anmelden")}
            </a>
          </Button>
        </>
      )}
    </form>
  );
}

export function DiscordIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
      <path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18.2 18.2 0 0 0-5.5 0L8.7 3a19.6 19.6 0 0 0-4.9 1.5C.7 9.1-.2 13.6.3 18a19.8 19.8 0 0 0 6 3l1.3-2.1a12.8 12.8 0 0 1-2-1l.5-.4a14 14 0 0 0 12 0l.5.4c-.6.4-1.3.7-2 1l1.3 2.1a19.7 19.7 0 0 0 6-3c.5-5.1-.9-9.5-3.6-13.6ZM8.1 15.3c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Zm7.8 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Z" />
    </svg>
  );
}
