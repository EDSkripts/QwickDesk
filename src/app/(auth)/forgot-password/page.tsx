"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordAction, type FormState } from "../actions";
import { AuthShell, FormMessage } from "../auth-shell";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(forgotPasswordAction, undefined);
  return (
    <AuthShell title={t("Passwort vergessen")} subtitle={t("Wir senden dir einen Link, mit dem du ein neues Passwort festlegen kannst.")}>
      <form action={action} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="email">{t("E-Mail-Adresse")}</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required className="h-10" />
        </div>
        <FormMessage error={state?.error} success={state?.success} />
        <Button type="submit" className="h-10 w-full rounded-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {t("Link anfordern")}
        </Button>
        <p className="text-center text-sm">
          <Link href="/login" className="text-muted-foreground hover:text-foreground">
            {t("Zurück zum Login")}
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
