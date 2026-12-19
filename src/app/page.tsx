import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { getCurrentUser, homePath } from "@/lib/auth/dal";
import { inviteUrl } from "@/lib/discord-guilds";
import { loadOverallStatus } from "@/lib/server/status-data";
import { cn } from "@/lib/utils";

/** Neutrale Einstiegsseite für nicht angemeldete Besucher – keinerlei interne Informationen. */
export default async function Landing() {
  const current = await getCurrentUser();
  if (current) redirect(homePath(current));
  const clientId = process.env.DISCORD_CLIENT_ID?.trim();
  const invite = clientId ? inviteUrl(clientId) : null;
  const status = await loadOverallStatus().catch(() => null);

  return (
    <main className="relative flex min-h-svh flex-col overflow-hidden bg-black">
      <Backdrop />
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 pt-6">
        <Logo />
        <nav className="flex items-center gap-2">
          <Link
            href="/status"
            className="hidden rounded-full px-4 py-2 text-sm text-foreground/80 transition-colors hover:text-foreground sm:inline-flex"
          >
            Status
          </Link>
          <Link
            href="/login"
            className="rounded-full px-4 py-2 text-sm text-foreground/80 transition-colors hover:text-foreground"
          >
            Anmelden
          </Link>
          <Link
            href="/register"
            className="rounded-full border border-white/10 px-4 py-2 text-sm text-foreground/90 transition-colors hover:border-white/30 hover:text-foreground"
          >
            Registrieren
          </Link>
        </nav>
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 pb-24 text-center">
        <Logo size="xl" />
        <p className="mt-12 max-w-md text-pretty text-[15px] leading-relaxed text-muted-foreground">
          Der All-in-One-Bot für deine Discord-Community: Tickets, Moderation, Begrüßung, Bewerbungen, Umfragen, Musik und Statistiken – alles im Web-Dashboard einstellen.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/register"
            className="group inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-black transition-transform hover:-translate-y-0.5"
          >
            Kostenlos registrieren
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          {invite && (
            <a
              href={invite}
              className="inline-flex items-center gap-2 rounded-full border border-white/12 px-6 py-3 text-sm font-medium text-foreground/90 transition-colors hover:border-white/30"
            >
              Bot einladen
            </a>
          )}
        </div>
      </section>

      <footer className="relative z-10 flex flex-col items-center gap-3 pb-6 text-xs text-muted-foreground/60">
        <Link
          href="/status"
          className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3.5 py-1.5 text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground"
        >
          <span className={cn("size-2 rounded-full", STATUS_DOT[status?.level ?? "unknown"])} />
          {status?.label ?? "Systemstatus"}
        </Link>
        <span>© {new Date().getFullYear()} QwickDesk</span>
      </footer>
    </main>
  );
}

const STATUS_DOT = {
  ok: "bg-emerald-400 shadow-[0_0_8px_rgb(52_211_153/0.7)]",
  degraded: "bg-amber-400",
  major: "bg-red-500",
  maintenance: "bg-[#5b9cff]",
  unknown: "bg-white/30",
} as const;

function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute left-1/2 top-1/2 h-[520px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(59_130_246/0.12),transparent)]" />
    </div>
  );
}
