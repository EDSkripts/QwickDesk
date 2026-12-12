import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Briefcase } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { db } from "@/lib/server/db";
import { questionsFor } from "@/lib/services/applications";
import { getSetting } from "@/lib/server/settings";
import { ApplyForm } from "./apply-form";
import { StatusLookup } from "./status-lookup";

export const metadata: Metadata = { title: "Bewerben" };
export const dynamic = "force-dynamic";

/** Öffentlicher Bewerbungsbereich – zeigt nur aktive Positionen und deren Fragen, keine internen Daten. */
export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ position?: string; nr?: string }> }) {
  const { position: key, nr } = await searchParams;
  const positions = await db.applicationPosition.findMany({ where: { active: true }, orderBy: [{ position: "asc" }, { name: "asc" }] });
  const selected = key ? positions.find((p) => p.key === key) : undefined;

  return (
    <main className="relative min-h-svh overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-25%] h-[640px] w-[1000px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(255_255_255/0.04),transparent)]" />
      </div>
      <header className="relative z-10 mx-auto flex w-full max-w-3xl items-center justify-between px-6 pt-6">
        <Link href="/"><Logo /></Link>
        <Link href="/login" className="rounded-full border border-white/10 px-4 py-2 text-sm text-foreground/90 transition-colors hover:border-white/25">Team-Login</Link>
      </header>

      <section className="relative z-10 mx-auto w-full max-w-3xl px-6 pb-20 pt-12">
        {selected ? <PositionForm id={selected.id} name={selected.name} description={selected.description} /> : <PositionList positions={positions} />}
        {!selected && <div id="status" className="mt-12 scroll-mt-8"><StatusLookup initialNumber={nr?.slice(0, 20)} /></div>}
      </section>
    </main>
  );
}

function PositionList({ positions }: { positions: { id: string; key: string; name: string; description: string | null }[] }) {
  return (
    <>
      <p className="nx-kicker mb-4">Bewerbung</p>
      <h1 className="text-balance text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">Werde Teil des Teams.</h1>
      <p className="mt-4 max-w-xl text-pretty text-[15px] leading-relaxed text-muted-foreground">
        Wähle die Position, die zu dir passt, und beantworte ein paar Fragen. Wir melden uns über Discord bei dir.
      </p>
      {positions.length === 0 ? (
        <p className="nx-card mt-10 p-6 text-sm text-muted-foreground">Aktuell sind keine Positionen ausgeschrieben. Schau später wieder vorbei!</p>
      ) : (
        <ul className="mt-10 grid gap-3 sm:grid-cols-2">
          {positions.map((p) => (
            <li key={p.id}>
              <Link href={`/bewerben?position=${encodeURIComponent(p.key)}`} className="nx-card group flex h-full flex-col p-5 transition-colors hover:border-primary/40">
                <span className="flex items-center gap-2 font-medium"><Briefcase className="size-4 text-primary" /> {p.name}</span>
                {p.description && <span className="mt-2 line-clamp-3 text-sm text-muted-foreground">{p.description}</span>}
                <span className="mt-4 inline-flex items-center gap-1 text-sm text-primary">Jetzt bewerben <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

async function PositionForm({ id, name, description }: { id: string; name: string; description: string | null }) {
  const [questions, privacy] = await Promise.all([questionsFor(id), getSetting("privacy")]);
  return (
    <>
      <Link href="/bewerben" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Alle Positionen</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-[-0.03em]">Bewerbung als {name}</h1>
      {description && <p className="mt-3 text-pretty text-[15px] leading-relaxed text-muted-foreground">{description}</p>}
      <div className="nx-card mt-8 p-6 sm:p-8">
        <ApplyForm
          positionId={id}
          retentionDays={privacy.applicationRetentionDays}
          questions={questions.map((q) => ({
            id: q.id, label: q.label, placeholder: q.placeholder, type: q.type, required: q.required,
            options: Array.isArray(q.options) ? (q.options as string[]) : [], minLength: q.minLength, maxLength: q.maxLength,
          }))}
        />
      </div>
    </>
  );
}
