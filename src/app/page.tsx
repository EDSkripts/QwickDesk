import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { getCurrentUser } from "@/lib/auth/dal";

/** Neutrale Einstiegsseite für nicht angemeldete Besucher – keinerlei interne Informationen. */
export default async function Landing() {
  if (await getCurrentUser()) redirect("/dashboard");

  return (
    <main className="relative flex min-h-svh flex-col overflow-hidden">
      <Backdrop />
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 pt-6">
        <Logo />
        <Link
          href="/login"
          className="rounded-full border border-white/10 px-4 py-2 text-sm text-foreground/90 transition-colors hover:border-white/25 hover:text-foreground"
        >
          Anmelden
        </Link>
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 pb-24 text-center">
        <p className="nx-kicker mb-5">Maavim Modding Team</p>
        <h1 className="text-balance text-5xl font-semibold leading-[1.02] tracking-[-0.045em] sm:text-7xl">
          Ein Team.
          <br />
          <span className="text-muted-foreground">Ein Ort.</span>
        </h1>
        <p className="mt-6 max-w-md text-pretty text-[15px] leading-relaxed text-muted-foreground">
          Du willst mitmachen? Bewirb dich direkt hier – Teammitglieder melden sich über den Login an.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/bewerben"
            className="group inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-transform hover:-translate-y-0.5"
          >
            Jetzt bewerben
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full border border-white/10 px-6 py-3 text-sm font-medium text-foreground/90 transition-colors hover:border-white/25"
          >
            Team-Login
          </Link>
        </div>
      </section>

      <footer className="relative z-10 pb-6 text-center text-xs text-muted-foreground/70">
        © {new Date().getFullYear()} Maavim Modding Team
      </footer>
    </main>
  );
}

function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute left-1/2 top-[-20%] h-[720px] w-[1100px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(79_140_255/0.16),transparent)]" />
      <div
        className="absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(rgb(148 163 184 / 0.06) 1px, transparent 1px), linear-gradient(90deg, rgb(148 163 184 / 0.06) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
        }}
      />
    </div>
  );
}
