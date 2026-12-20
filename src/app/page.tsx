import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight, ChartNoAxesColumn, Gavel, Hammer, LayoutDashboard, Mail, MousePointerClick, Music, Plus, Radio, ScanFace, ShieldCheck,
  Sparkles, Ticket, UserPlus, Wand2, Workflow,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { getCurrentUser, homePath } from "@/lib/auth/dal";
import { inviteUrl } from "@/lib/discord-guilds";
import { loadOverallStatus } from "@/lib/server/status-data";
import { loadMaintenances } from "@/lib/server/maintenance";
import { bannerMaintenance } from "@/lib/status/maintenance";
import { MaintenanceNotice } from "@/components/status/maintenance-notice";
import { Reveal } from "@/components/landing/reveal";
import { COMING_SOON, DashboardMock, HeroVisual, Marquee, TicketMock, faqClasses, lineClass } from "@/components/landing/showcase";
import { PartnerMarquee } from "@/components/landing/partners";
import { loadVisiblePartners } from "@/lib/server/partners";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "QwickDesk – der Community-Bot für Discord",
  description: "Tickets, Moderation, Captcha, Begrüßung, Musik und Statistiken für deinen Discord-Server – alles in einem Bot, bequem im Web-Dashboard eingestellt.",
};

const FEATURES = [
  {
    icon: ShieldCheck, title: "Sicherheit", text: "Schütze deinen Server rund um die Uhr – automatisch.",
    points: ["Captcha-Verifizierung für neue Mitglieder", "Anti-Raid & Spam-Schutz mit Lockdown", "Moderation mit Verwarnungen und Fallakte", "Wortfilter und Server-Log"],
  },
  {
    icon: Sparkles, title: "Community", text: "Mehr Leben und Ordnung auf deinem Server.",
    points: ["Begrüßung mit Willkommensbild", "Rollen per Knopf selbst wählen", "Statistik-Kanäle mit Live-Zahlen", "Temporäre Sprachkanäle"],
  },
  {
    icon: Music, title: "Musik", text: "Ein eigener Musik-Bot, der einfach läuft.",
    points: ["Eigene Playlist oder Radiosender", "Dauerhaft im Sprachkanal", "„Jetzt läuft“ mit Überspringen-Knopf", "Lautstärke im Chat steuerbar"],
  },
  {
    icon: Workflow, title: "Automatisierung", text: "Wiederkehrendes erledigt der Bot für dich.",
    points: ["Auto-Antworten auf Schlüsselwörter", "Geplante Nachrichten", "Gestaltete Embed-Nachrichten", "Social-Media-Benachrichtigungen"],
  },
] as const;

const STEPS = [
  { icon: UserPlus, title: "Registrieren", text: "Melde dich mit deinem Discord-Konto an – ohne extra Passwort." },
  { icon: MousePointerClick, title: "Bot einladen", text: "Wähle deinen Server und lade QwickDesk mit einem Klick ein." },
  { icon: Wand2, title: "Module einschalten", text: "Schalte im Dashboard ein, was du brauchst – fertig." },
] as const;

const FAQ = [
  { q: "Was ist QwickDesk?", a: "QwickDesk ist ein Discord-Bot mit Web-Dashboard. Du stellst Tickets, Moderation, Begrüßung, Musik, Statistiken und vieles mehr bequem im Browser ein, statt Befehle auswendig zu lernen." },
  { q: "Was kostet QwickDesk?", a: "Die Registrierung ist kostenlos. Du brauchst nur ein Discord-Konto und einen Server, auf dem du Verwaltungsrechte hast." },
  { q: "Brauche ich Programmierkenntnisse?", a: "Nein. Alles wird über Schalter, Auswahllisten und Textfelder eingestellt. Bei vielen Modulen siehst du vorher eine Vorschau, wie es in Discord aussieht." },
  { q: "Wie lade ich den Bot ein?", a: "Registriere dich mit Discord, wähle unter „Meine Server“ deinen Server und klicke auf „Bot einladen“. Danach schaltest du die gewünschten Module im Dashboard ein." },
  { q: "Welche Rechte braucht der Bot?", a: "Beim Einladen zeigt dir Discord, welche Rechte der Bot anfragt. Er braucht sie für Tickets, Rollen und Moderation. Du kannst sie in Discord jederzeit anpassen." },
  { q: "Kann ich mehrere Server verwalten?", a: "Ja. Unter „Meine Server“ siehst du alle Server, die du verwalten darfst, und wechselst mit einem Klick zwischen ihnen." },
  { q: "Wie werden meine Daten gespeichert?", a: "Jeder Server bekommt seine eigene Datenbank. Zugangsdaten wie Tokens bleiben auf dem Server und werden im Dashboard nie angezeigt." },
  { q: "Was bedeutet „In Arbeit“ bei einem Modul?", a: "Einige Module wie KI-Assistent, Bewerbungen oder Umfragen stellen wir gerade fertig. Wir schalten sie Schritt für Schritt frei – bis dahin steht im Dashboard „In Arbeit“." },
  { q: "Was passiert bei Störungen oder Wartungen?", a: "Auf unserer Statusseite siehst du jederzeit, ob alle Dienste laufen. Geplante Wartungsarbeiten kündigen wir dort, im Dashboard und auf unserem Discord vorher an." },
  { q: "Wo bekomme ich Hilfe?", a: "Schreib uns an info@qwickdesk.de oder eröffne ein Ticket auf unserem Discord-Server." },
] as const;

const STATUS_DOT = {
  ok: "bg-emerald-400 shadow-[0_0_8px_rgb(52_211_153/0.7)]",
  degraded: "bg-amber-400",
  major: "bg-red-500",
  maintenance: "bg-[#5b9cff]",
  unknown: "bg-white/30",
} as const;

/** Öffentliche Startseite: erklärt den Bot. Angemeldete Nutzer landen direkt im Dashboard. */
export default async function Landing() {
  const current = await getCurrentUser();
  if (current) redirect(homePath(current));
  const clientId = process.env.DISCORD_CLIENT_ID?.trim();
  const invite = clientId ? inviteUrl(clientId) : null;
  const [status, maintenance, partners] = await Promise.all([
    loadOverallStatus().catch(() => null),
    loadMaintenances().then((l) => bannerMaintenance(l)).catch(() => null),
    loadVisiblePartners().catch(() => []),
  ]);

  return (
    <main className="relative min-h-svh overflow-x-hidden bg-black">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[900px] bg-[radial-gradient(ellipse_at_top,rgb(63_144_255/0.16),transparent_60%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.025)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.025)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />

      {maintenance && <MaintenanceNotice m={maintenance} className="relative z-20" />}

      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/60 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-5">
          <Link href="/" aria-label="QwickDesk Startseite" className="shrink-0"><LogoMark className="size-9 min-[400px]:hidden" /><Logo tagline={null} className="hidden min-[400px]:inline-flex" /></Link>
          <nav className="flex items-center gap-1 text-sm">
            <a href="#funktionen" className="hidden rounded-full px-3 py-2 text-foreground/70 transition-colors hover:text-foreground md:inline-flex">Funktionen</a>
            <a href="#so-gehts" className="hidden rounded-full px-3 py-2 text-foreground/70 transition-colors hover:text-foreground md:inline-flex">So geht’s</a>
            <a href="#faq" className="hidden rounded-full px-3 py-2 text-foreground/70 transition-colors hover:text-foreground md:inline-flex">FAQ</a>
            <Link href="/partner" className="hidden rounded-full px-3 py-2 text-foreground/70 transition-colors hover:text-foreground lg:inline-flex">Partner</Link>
            <Link href="/status" className="hidden rounded-full px-3 py-2 text-foreground/70 transition-colors hover:text-foreground sm:inline-flex">Status</Link>
            <Link href="/login" className="rounded-full px-2 py-2 text-foreground/80 transition-colors hover:text-foreground sm:px-3">Anmelden</Link>
            <Link href="/register" className="ml-1 shrink-0 rounded-full bg-white px-3 py-2 font-medium text-black transition-transform hover:-translate-y-0.5 sm:px-4">Registrieren</Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pb-16 pt-14 md:grid-cols-[1.05fr_1fr] md:pt-20">
        <div>
          <Reveal>
            <Link href="/status" className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-xs text-muted-foreground transition-colors hover:border-white/25 hover:text-foreground">
              <span className={cn("size-2 rounded-full", STATUS_DOT[status?.level ?? "unknown"])} />
              {status?.label ?? "Systemstatus"}
            </Link>
          </Reveal>
          <Reveal delay={80}>
            <h1 className="mt-6 font-heading text-[40px] font-bold leading-[1.04] tracking-[-0.03em] sm:text-[52px] lg:text-[62px]">
              Dein Discord.<br />
              <span className="whitespace-nowrap bg-gradient-to-r from-[#3f90ff] via-[#5b9cff] to-cyan-300 bg-clip-text text-transparent">Ein Dashboard.</span>
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-6 max-w-lg text-pretty text-[17px] leading-relaxed text-muted-foreground">
              QwickDesk ist der All-in-One-Bot für deine Community: Tickets, Moderation, Captcha, Begrüßung, Musik und Statistiken – alles in einem Bot, bequem im Browser eingestellt. Ohne eine Zeile Code.
            </p>
          </Reveal>
          <Reveal delay={240}>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/register" className="group inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-black shadow-[0_0_40px_-8px_rgb(91_156_255/0.7)] transition-transform hover:-translate-y-0.5">
                Kostenlos registrieren
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              {invite && (
                <a href={invite} className="inline-flex items-center gap-2 rounded-full border border-white/12 px-6 py-3 text-sm font-medium text-foreground/90 transition-colors hover:border-white/30">
                  Bot einladen
                </a>
              )}
            </div>
          </Reveal>
        </div>
        <Reveal delay={120}>
          <HeroVisual />
        </Reveal>
      </section>

      <Reveal className="relative z-10 mx-auto max-w-6xl px-5">
        <Marquee />
      </Reveal>

      {/* Tickets */}
      <section id="funktionen" className="relative z-10 mx-auto w-full max-w-6xl scroll-mt-24 px-5 pt-28">
        <div className="grid items-center gap-12 md:grid-cols-2">
          <Reveal>
            <span className="inline-flex items-center gap-2 text-sm font-medium text-[#5b9cff]"><Ticket className="size-4" /> Tickets & Support</span>
            <h2 className="mt-3 font-heading text-3xl font-bold tracking-tight sm:text-4xl">Support ohne Chaos.</h2>
            <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">
              Mitglieder öffnen per Klick ein privates Ticket – sortiert nach Kategorien. Dein Team antwortet in Discord oder im Dashboard, jedes Ticket wird als Transkript archiviert. Mit Support-Warteraum, Öffnungszeiten und Antwortvorlagen.
            </p>
            <ul className="mt-6 grid gap-2 text-sm text-foreground/85 sm:grid-cols-2">
              {["Eigene Kategorien und Limits", "Transkripte zum Nachlesen", "Support-Rollen und Zuweisung", "Warteraum mit Benachrichtigung"].map((p) => (
                <li key={p} className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-[#3f90ff]" />{p}</li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={120}>
            <div className="relative">
              <div aria-hidden className="absolute -inset-6 rounded-[32px] bg-[radial-gradient(closest-side,rgb(63_144_255/0.18),transparent)]" />
              <div className="relative rotate-[-1.5deg] transition-transform duration-500 hover:rotate-0"><TicketMock /></div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Funktionen */}
      <section className="relative z-10 mx-auto w-full max-w-6xl px-5 pt-28">
        <Reveal className="mx-auto max-w-2xl text-center">
          <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">Alles, was dein Server braucht.</h2>
          <p className="mt-4 text-muted-foreground">Schalte nur ein, was du wirklich brauchst. Jedes Modul lässt sich einzeln einstellen.</p>
        </Reveal>
        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={i * 90}>
              <div className="group relative h-full overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.04] to-transparent p-6 transition-colors hover:border-[#3f90ff]/40">
                <div aria-hidden className="absolute -right-16 -top-16 size-48 rounded-full bg-[#3f90ff]/10 blur-3xl transition-opacity group-hover:opacity-100 md:opacity-0" />
                <span className="grid size-11 place-items-center rounded-xl border border-[#3f90ff]/30 bg-[#3f90ff]/10"><f.icon className="size-5 text-[#5b9cff]" /></span>
                <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
                <ul className="mt-4 space-y-1.5 text-sm text-foreground/85">
                  {f.points.map((p) => <li key={p} className="flex items-center gap-2"><span className="size-1 rounded-full bg-[#5b9cff]" />{p}</li>)}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-6">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-white/10 px-5 py-4">
            <span className="mr-2 inline-flex items-center gap-2 text-sm text-muted-foreground"><Hammer className="size-4 text-warning" /> Bald verfügbar:</span>
            {COMING_SOON.map(({ label, icon: Icon }) => (
              <span key={label} className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] px-3 py-1 text-xs text-foreground/70"><Icon className="size-3.5" />{label}</span>
            ))}
          </div>
        </Reveal>
      </section>

      {/* Dashboard */}
      <section className="relative z-10 mx-auto w-full max-w-6xl px-5 pt-28">
        <div className="grid items-center gap-12 md:grid-cols-[1fr_1.1fr]">
          <Reveal>
            <span className="inline-flex items-center gap-2 text-sm font-medium text-[#5b9cff]"><LayoutDashboard className="size-4" /> Web-Dashboard</span>
            <h2 className="mt-3 font-heading text-3xl font-bold tracking-tight sm:text-4xl">Einstellen statt programmieren.</h2>
            <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">
              Jedes Modul schaltest du mit einem Klick an. Kanäle und Rollen wählst du aus einer Liste, Texte schreibst du direkt im Browser. Der Bot übernimmt Änderungen innerhalb weniger Sekunden.
            </p>
            <div className="mt-6 flex flex-wrap gap-2 text-xs text-muted-foreground">
              {[{ i: ScanFace, t: "Vorschau vor dem Posten" }, { i: Gavel, t: "Protokoll aller Änderungen" }, { i: ChartNoAxesColumn, t: "Statistiken" }, { i: Radio, t: "Live-Status" }].map(({ i: I, t }) => (
                <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] px-3 py-1"><I className="size-3.5 text-[#5b9cff]" />{t}</span>
              ))}
            </div>
          </Reveal>
          <Reveal delay={120}><DashboardMock /></Reveal>
        </div>
      </section>

      {/* So geht's */}
      <section id="so-gehts" className="relative z-10 mx-auto w-full max-w-6xl scroll-mt-24 px-5 pt-28">
        <Reveal className="text-center">
          <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">In drei Schritten startklar.</h2>
        </Reveal>
        <div className="relative mt-14">
          <div aria-hidden className={cn("absolute left-[16%] right-[16%] top-7 hidden h-px md:block", lineClass)} />
          <ol className="grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal as="li" key={s.title} delay={i * 140} className="relative text-center">
                <span className="relative mx-auto grid size-14 place-items-center rounded-2xl border border-[#3f90ff]/40 bg-[#07101f] shadow-[0_0_30px_-6px_rgb(63_144_255/0.6)]">
                  <s.icon className="size-6 text-[#5b9cff]" />
                  <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-[#3f90ff] text-xs font-bold text-white">{i + 1}</span>
                </span>
                <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">{s.text}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="relative z-10 mx-auto w-full max-w-3xl scroll-mt-24 px-5 pt-28">
        <Reveal className="text-center">
          <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">Häufige Fragen</h2>
          <p className="mt-3 text-muted-foreground">Deine Frage ist nicht dabei? Schreib uns an <a href="mailto:info@qwickdesk.de" className="text-[#5b9cff] hover:underline">info@qwickdesk.de</a>.</p>
        </Reveal>
        <div className="mt-10 space-y-3">
          {FAQ.map((f, i) => (
            <Reveal key={f.q} delay={Math.min(i, 5) * 50}>
              <details className={cn("group rounded-2xl border border-white/[0.08] bg-white/[0.02] transition-colors open:border-[#3f90ff]/30 open:bg-white/[0.035]", faqClasses.item)}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-medium">
                  {f.q}
                  <Plus className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-300", faqClasses.icon)} />
                </summary>
                <p className={cn("px-5 pb-5 text-sm leading-relaxed text-muted-foreground", faqClasses.body)}>{f.a}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Partner */}
      {partners.length > 0 && (
        <section id="partner" className="relative z-10 scroll-mt-24 pt-28">
          <Reveal className="mx-auto w-full max-w-6xl px-5 text-center">
            <h2 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">Unsere Partner</h2>
            <p className="mt-3 text-muted-foreground">Communitys und Projekte, mit denen wir zusammenarbeiten.</p>
          </Reveal>
          <div className="mt-10">
            <PartnerMarquee partners={partners} />
          </div>
          <div className="mt-6 text-center">
            <Link href="/partner" className="group inline-flex items-center gap-1.5 text-sm text-[#5b9cff] hover:underline">
              Alle Partner ansehen <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </section>
      )}

      {/* Abschluss */}
      <section className="relative z-10 mx-auto w-full max-w-6xl px-5 py-28">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-[#3f90ff]/25 bg-gradient-to-br from-[#0b1a33] via-[#070d1a] to-black px-6 py-14 text-center sm:px-12">
            <div aria-hidden className="absolute left-1/2 top-0 h-64 w-[700px] -translate-x-1/2 bg-[radial-gradient(closest-side,rgb(63_144_255/0.3),transparent)]" />
            <h2 className="relative font-heading text-3xl font-bold tracking-tight sm:text-5xl">Bereit für QwickDesk?</h2>
            <p className="relative mx-auto mt-4 max-w-md text-muted-foreground">Registrieren, Bot einladen, Module einschalten – in wenigen Minuten startklar.</p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/register" className="group inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-black transition-transform hover:-translate-y-0.5">
                Kostenlos registrieren <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              {invite && <a href={invite} className="inline-flex items-center rounded-full border border-white/15 px-6 py-3 text-sm font-medium transition-colors hover:border-white/35">Bot einladen</a>}
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="relative z-10 border-t border-white/[0.06]">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row">
          <Logo tagline={null} />
          <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link href="/status" className="hover:text-foreground">Status</Link>
            <Link href="/partner" className="hover:text-foreground">Partner</Link>
            <Link href="/login" className="hover:text-foreground">Anmelden</Link>
            <Link href="/register" className="hover:text-foreground">Registrieren</Link>
            <a href="mailto:info@qwickdesk.de" className="inline-flex items-center gap-1.5 hover:text-foreground"><Mail className="size-3.5" /> info@qwickdesk.de</a>
          </nav>
          <span className="text-xs">© {new Date().getFullYear()} QwickDesk</span>
        </div>
      </footer>
    </main>
  );
}
