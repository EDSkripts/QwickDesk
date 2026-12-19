import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/dal";
import { signupEnabled } from "@/lib/auth/discord-oauth";
import { AuthShell } from "../auth-shell";
import { DiscordIcon } from "../login/login-form";

export const metadata: Metadata = { title: "Registrieren" };

const VORTEILE = [
  "Kein Passwort nötig – du meldest dich mit Discord an.",
  "Deine Server erscheinen direkt in der Liste, sobald du dort verwalten darfst.",
  "Bot einladen und alle Module im Dashboard einstellen.",
];

/** Registrierung neuer Nutzer – ausschließlich über Discord (das Konto entsteht beim ersten Login). */
export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  const ready =
    signupEnabled() && process.env.DISCORD_OAUTH_ENABLED === "true" && !!process.env.DISCORD_CLIENT_ID && !!process.env.DISCORD_CLIENT_SECRET;

  return (
    <AuthShell title="Konto erstellen" subtitle="Starte mit QwickDesk in wenigen Sekunden.">
      <ul className="space-y-2.5 text-sm text-muted-foreground">
        {VORTEILE.map((v) => (
          <li key={v} className="flex gap-2.5">
            <Check className="mt-0.5 size-4 shrink-0 text-[#5b9cff]" />
            {v}
          </li>
        ))}
      </ul>

      {ready ? (
        <Button asChild className="mt-7 h-11 w-full rounded-full bg-[#5865f2] text-white hover:bg-[#4752c4]">
          <a href="/api/auth/discord">
            <DiscordIcon />
            Mit Discord registrieren
          </a>
        </Button>
      ) : (
        <p className="mt-7 rounded-xl border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
          Die Registrierung ist gerade nicht verfügbar. Bitte versuche es später noch einmal.
        </p>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Schon ein Konto?{" "}
        <Link href="/login" className="text-foreground underline-offset-4 hover:underline">
          Anmelden
        </Link>
      </p>
    </AuthShell>
  );
}
