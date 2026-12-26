import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Check } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/dal";
import { signupOpen } from "@/lib/server/access-control";
import { AuthShell } from "../auth-shell";
import { DiscordIcon } from "../login/login-form";

export const metadata: Metadata = { get title() { return t("Registrieren"); } };

const VORTEILE = [
  "Kein Passwort nötig – du meldest dich mit Discord an.",
  "Deine Server erscheinen direkt in der Liste, sobald du dort verwalten darfst.",
  "Bot einladen und alle Module im Dashboard einstellen.",
];

/** Registrierung neuer Nutzer – ausschließlich über Discord (das Konto entsteht beim ersten Login). */
export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  const ready =
    (await signupOpen()) && process.env.DISCORD_OAUTH_ENABLED === "true" && !!process.env.DISCORD_CLIENT_ID && !!process.env.DISCORD_CLIENT_SECRET;

  return (
    <AuthShell title={t("Konto erstellen")} subtitle={t("Starte mit QwickDesk in wenigen Sekunden.")}>
      <ul className="space-y-2.5 text-sm text-muted-foreground">
        {VORTEILE.map((v) => (
          <li key={v} className="flex gap-2.5">
            <Check className="mt-0.5 size-4 shrink-0 text-[#5b9cff]" />
            {t(v)}
          </li>
        ))}
      </ul>

      {ready ? (
        // Eigener Discord-Knopf statt <Button>: der Standard-Knopf bringt den hellen Akzent-Verlauf mit
        <a
          href="/api/auth/discord"
          className="mt-7 flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#5865f2] text-sm font-medium text-white shadow-[0_8px_24px_-8px_rgb(88_101_242/0.6)] transition-colors hover:bg-[#4752c4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-black [&_svg]:size-[18px]"
        >
          <DiscordIcon />
          {t("Mit Discord registrieren")}
        </a>
      ) : (
        <p className="mt-7 rounded-xl border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
          {t("Die Registrierung ist gerade geschlossen. Wenn du schon ein Konto hast, kannst du dich wie gewohnt anmelden.")}
        </p>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        {t("Schon ein Konto?")}{" "}
        <Link href="/login" className="text-foreground underline-offset-4 hover:underline">
          {t("Anmelden")}
        </Link>
      </p>
    </AuthShell>
  );
}
