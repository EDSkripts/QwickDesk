"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetPasswordAction, type FormState } from "../actions";
import { FormMessage } from "../auth-shell";

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resetPasswordAction, undefined);
  if (state?.success) {
    return (
      <div className="space-y-5">
        <FormMessage success={state.success} />
        <Button asChild className="h-10 w-full rounded-full">
          <Link href="/login">{t("Zum Login")}</Link>
        </Button>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="token" value={token} />
      <div className="space-y-2">
        <Label htmlFor="password">{t("Neues Passwort")}</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} className="h-10" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm">{t("Passwort bestätigen")}</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10} className="h-10" />
      </div>
      <FormMessage error={state?.error ?? (!token ? t("Kein gültiger Link.") : undefined)} />
      <Button type="submit" className="h-10 w-full rounded-full" disabled={pending || !token}>
        {pending && <Loader2 className="animate-spin" />}
        {t("Passwort speichern")}
      </Button>
    </form>
  );
}
