import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Briefcase, CheckCircle2 } from "lucide-react";
import { LanguageSwitch } from "@/components/common/language-switch";
import { Logo } from "@/components/brand/logo";
import { db, markRequestTenant } from "@/lib/server/db";
import { questionsFor } from "@/lib/services/applications";
import { getSetting } from "@/lib/server/settings";
import { ApplyForm } from "./apply-form";
import { StatusLookup } from "./status-lookup";
import { requirementLines, requirementSections } from "@/lib/public-application";

export const metadata: Metadata = { get title() { return t("Bewerben"); } };
export const dynamic = "force-dynamic";

/** Öffentlicher Bewerbungsbereich – zeigt nur aktive Positionen und deren Fragen, keine internen Daten. */
export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ position?: string; nr?: string }> }) {
  markRequestTenant(null); // öffentlich: immer Hauptdatenbank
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
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <Link href="/login" className="rounded-full border border-white/10 px-4 py-2 text-sm text-foreground/90 transition-colors hover:border-white/25">{t("Team-Login")}</Link>
        </div>
      </header>

      <section className="relative z-10 mx-auto w-full max-w-3xl px-6 pb-20 pt-12">
        {selected ? <PositionForm id={selected.id} name={selected.name} description={selected.description} requirements={reqs(selected.requirements)} /> : <PositionList positions={positions} />}
        {!selected && <div id="status" className="mt-12 scroll-mt-8"><StatusLookup initialNumber={nr?.slice(0, 20)} /></div>}
      </section>
    </main>
  );
}

const reqs = (s: string | null) => requirementLines(s);

/** `Code`-Stellen wie in Discord/Markdown hervorheben */
function RichText({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`)/g).map((part, i) => (part.startsWith("`") && part.endsWith("`") && part.length > 2 ? <code key={i} className="rounded bg-white/10 px-1 py-px font-mono text-[0.9em] text-foreground">{part.slice(1, -1)}</code> : part))}</>;
}

function Requirements({ items, compact }: { items: string[]; compact?: boolean }) {
  const sections = requirementSections(items);
  if (sections.length === 0) return null;
  if (compact) {
    const all = sections.flatMap((s) => s.items);
    const shown = (sections[0].items.length ? sections[0].items : all).slice(0, 3);
    return (
      <ul className="mt-3 space-y-1">
        {shown.map((r) => <li key={r} className="flex items-start gap-2 text-xs text-muted-foreground"><CheckCircle2 className="mt-px size-3 shrink-0 text-foreground/70" /> <span><RichText text={r} /></span></li>)}
        {all.length > shown.length && <li className="pl-5 text-xs text-muted-foreground">+ {all.length - shown.length} {t("weitere")}</li>}
      </ul>
    );
  }
  return (
    <div className="space-y-5">
      {sections.map((sec, i) => (
        <div key={`${sec.title}-${i}`}>
          {sec.title && i > 0 && <h3 className="mb-2 text-sm font-medium text-foreground">{sec.title}</h3>}
          <ul className="space-y-2">
            {sec.items.map((r) => (
              <li key={r} className="flex items-start gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-foreground/70" /> <span><RichText text={r} /></span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function PositionList({ positions }: { positions: { id: string; key: string; name: string; description: string | null; requirements: string | null }[] }) {
  return (
    <>
      <p className="nx-kicker mb-4">{t("Bewerbung")}</p>
      <h1 className="text-balance text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">{t("Werde Teil des Teams.")}</h1>
      <p className="mt-4 max-w-xl text-pretty text-[15px] leading-relaxed text-muted-foreground">
        {t("Wähle die Position, die zu dir passt, und beantworte ein paar Fragen. Wir melden uns über Discord bei dir.")}
      </p>
      {positions.length === 0 ? (
        <p className="nx-card mt-10 p-6 text-sm text-muted-foreground">{t("Aktuell sind keine Positionen ausgeschrieben. Schau später wieder vorbei!")}</p>
      ) : (
        <ul className="mt-10 grid gap-3 sm:grid-cols-2">
          {positions.map((p) => (
            <li key={p.id}>
              <Link href={`/bewerben?position=${encodeURIComponent(p.key)}`} className="nx-card group flex h-full flex-col p-5 transition-colors hover:border-primary/40">
                <span className="flex items-center gap-2 font-medium"><Briefcase className="size-4 text-primary" /> {p.name}</span>
                {p.description && <span className="mt-2 line-clamp-3 text-sm text-muted-foreground">{p.description}</span>}
                <Requirements items={reqs(p.requirements)} compact />
                <span className="mt-4 inline-flex items-center gap-1 text-sm text-primary">{t("Jetzt bewerben")} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

async function PositionForm({ id, name, description, requirements }: { id: string; name: string; description: string | null; requirements: string[] }) {
  const [questions, privacy] = await Promise.all([questionsFor(id), getSetting("privacy")]);
  return (
    <>
      <Link href="/bewerben" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> {t("Alle Positionen")}</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-[-0.03em]">{t("Bewerbung als")} {name}</h1>
      {description && <p className="mt-3 text-pretty text-[15px] leading-relaxed text-muted-foreground">{description}</p>}
      {requirements.length > 0 && (
        <div className="nx-card mt-6 p-5 sm:p-6">
          <h2 className="mb-3 font-medium">{requirementSections(requirements)[0]?.title ?? t("Das solltest du mitbringen")}</h2>
          <Requirements items={requirements} />
        </div>
      )}
      <div className="nx-card mt-6 p-6 sm:p-8">
        <ApplyForm
          positionId={id}
          retentionDays={privacy.applicationRetentionDays}
          hasRequirements={requirements.length > 0}
          questions={questions.map((q) => ({
            id: q.id, label: q.label, placeholder: q.placeholder, type: q.type, required: q.required,
            options: Array.isArray(q.options) ? (q.options as string[]) : [], minLength: q.minLength, maxLength: q.maxLength,
          }))}
        />
      </div>
    </>
  );
}
