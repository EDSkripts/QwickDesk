import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { getCurrentUser } from "@/lib/auth/dal";

/** Neutrale Einstiegsseite für nicht angemeldete Besucher – keinerlei interne Informationen. */
export default async function Landing() {
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <main className="relative flex min-h-svh flex-col overflow-hidden bg-black">
      <Backdrop />
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 pt-6">
        <Logo />
        <Link
          href="/login"
          className="rounded-full border border-white/10 px-4 py-2 text-sm text-foreground/90 transition-colors hover:border-white/30 hover:text-foreground"
        >
          Anmelden
        </Link>
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 pb-24 text-center">
        <Logo size="xl" tagline="the next chapter" />
        <p className="mt-14 max-w-md text-pretty text-[15px] leading-relaxed text-muted-foreground">
          Das Maavim Modding Team. Du willst mitmachen? Bewirb dich direkt hier – Teammitglieder melden sich über den Login an.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/bewerben"
            className="group inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-black transition-transform hover:-translate-y-0.5"
          >
            Jetzt bewerben
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full border border-white/12 px-6 py-3 text-sm font-medium text-foreground/90 transition-colors hover:border-white/30"
          >
            Team-Login
          </Link>
        </div>
        <Link href="/bewerben#status" className="mt-6 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">
          Schon beworben? Bewerbungsstand prüfen
        </Link>
      </section>

      <footer className="relative z-10 pb-6 text-center text-xs text-muted-foreground/60">
        © {new Date().getFullYear()} Maavim Modding Team
      </footer>
    </main>
  );
}

function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute left-1/2 top-1/2 h-[520px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(255_255_255/0.045),transparent)]" />
    </div>
  );
}
