import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/dal";
import { AuthShell } from "../auth-shell";
import { LoginForm } from "./login-form";
import type { PageArgs } from "@/lib/types";

export const metadata: Metadata = { title: "Anmelden" };

const OAUTH_ERRORS: Record<string, string> = {
  oauth_state: "Die Discord-Anmeldung ist abgelaufen. Bitte erneut versuchen.",
  oauth_failed: "Die Discord-Anmeldung ist fehlgeschlagen.",
  oauth_unlinked: "Mit diesem Discord-Konto ist kein Teamzugang verknüpft.",
  oauth_disabled: "Dieses Konto ist deaktiviert.",
};

export default async function LoginPage({ searchParams }: PageArgs) {
  if (await getCurrentUser()) redirect("/dashboard");
  const sp = await searchParams;
  const err = typeof sp.error === "string" ? OAUTH_ERRORS[sp.error] : undefined;
  const discordEnabled =
    process.env.DISCORD_OAUTH_ENABLED === "true" && !!process.env.DISCORD_CLIENT_ID && !!process.env.DISCORD_CLIENT_SECRET;

  return (
    <AuthShell title="Willkommen zurück" subtitle="Melde dich an, um deine Server zu verwalten.">
      <LoginForm discordEnabled={discordEnabled} initialError={err} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Neu bei QwickDesk?{" "}
        <Link href="/register" className="text-foreground underline-offset-4 hover:underline">
          Konto erstellen
        </Link>
      </p>
    </AuthShell>
  );
}
