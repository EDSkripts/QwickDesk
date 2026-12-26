import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signupOpen } from "@/lib/server/access-control";
import { getCurrentUser } from "@/lib/auth/dal";
import { AuthShell } from "../auth-shell";
import { LoginForm } from "./login-form";
import type { PageArgs } from "@/lib/types";

export const metadata: Metadata = { get title() { return t("Anmelden"); } };

const OAUTH_ERRORS: Record<string, string> = {
  get oauth_state() { return t("Die Discord-Anmeldung ist abgelaufen. Bitte erneut versuchen."); },
  get oauth_failed() { return t("Die Discord-Anmeldung ist fehlgeschlagen."); },
  get oauth_unlinked() { return t("Mit diesem Discord-Konto ist kein Teamzugang verknüpft."); },
  get signup_closed() { return t("Zu diesem Discord-Konto gibt es noch kein QwickDesk-Konto, und die Registrierung ist gerade geschlossen."); },
  get oauth_disabled() { return t("Dieses Konto ist deaktiviert."); },
};

export default async function LoginPage({ searchParams }: PageArgs) {
  if (await getCurrentUser()) redirect("/dashboard");
  const canSignup = await signupOpen();
  const sp = await searchParams;
  const err = typeof sp.error === "string" ? OAUTH_ERRORS[sp.error] : undefined;
  const discordEnabled =
    process.env.DISCORD_OAUTH_ENABLED === "true" && !!process.env.DISCORD_CLIENT_ID && !!process.env.DISCORD_CLIENT_SECRET;

  return (
    <AuthShell title={t("Willkommen zurück")} subtitle={t("Melde dich an, um deine Server zu verwalten.")}>
      <LoginForm discordEnabled={discordEnabled} initialError={err} />
      {canSignup && <p className="mt-6 text-center text-sm text-muted-foreground">
        {t("Neu bei QwickDesk?")}{" "}
        <Link href="/register" className="text-foreground underline-offset-4 hover:underline">
          {t("Konto erstellen")}
        </Link>
      </p>}
    </AuthShell>
  );
}
