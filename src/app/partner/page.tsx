import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { ArrowLeft, Handshake, Mail } from "lucide-react";
import { LanguageSwitch } from "@/components/common/language-switch";
import { Logo } from "@/components/brand/logo";
import { Reveal } from "@/components/landing/reveal";
import { PartnerCard } from "@/components/landing/partners";
import { loadVisiblePartners } from "@/lib/server/partners";

export const metadata: Metadata = {
  get title() { return t("Partner"); },
  get description() { return t("Communitys und Projekte, mit denen QwickDesk zusammenarbeitet."); },
};
export const dynamic = "force-dynamic";

export default async function PartnerPage() {
  const partners = await loadVisiblePartners().catch(() => []);
  return (
    <main className="relative min-h-svh overflow-x-hidden bg-black">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[700px] bg-[radial-gradient(ellipse_at_top,rgb(63_144_255/0.16),transparent_60%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.025)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.025)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />

      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/60 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-5">
          <Link href="/" aria-label={t("QwickDesk Startseite")} className="shrink-0"><Logo tagline={null} /></Link>
          <div className="flex items-center gap-2">
          <LanguageSwitch />
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-foreground/75 transition-colors hover:text-foreground">
            <ArrowLeft className="size-4" /> {t("Startseite")}
          </Link>
        </div>
        </div>
      </header>

      <section className="relative z-10 mx-auto w-full max-w-6xl px-5 pt-20 text-center">
        <Reveal>
          <span className="inline-flex items-center gap-2 rounded-full border border-[#3f90ff]/30 bg-[#3f90ff]/10 px-3 py-1 text-xs font-medium text-[#8bb8ff]">
            <Handshake className="size-3.5" /> {t("Partner")}
          </span>
          <h1 className="mt-5 font-heading text-4xl font-bold tracking-tight sm:text-5xl">{t("Gemeinsam stärker")}</h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">{t("Diese Communitys und Projekte begleiten QwickDesk. Schau bei ihnen vorbei!")}</p>
        </Reveal>
      </section>

      <section className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-24 pt-14">
        {partners.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {partners.map((p, i) => (
              <Reveal key={p.id} delay={Math.min(i, 7) * 70} className="h-full">
                <PartnerCard p={p} />
              </Reveal>
            ))}
          </div>
        ) : (
          <p className="text-center text-muted-foreground">{t("Bald findest du hier unsere Partner.")}</p>
        )}

        <Reveal className="mt-16">
          <div className="rounded-3xl border border-white/[0.08] bg-white/[0.02] px-6 py-10 text-center">
            <h2 className="font-heading text-2xl font-bold">{t("Partner werden?")}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{t("Du betreibst eine Community oder ein Projekt und möchtest mit QwickDesk zusammenarbeiten? Schreib uns.")}</p>
            <a href="mailto:info@qwickdesk.de?subject=Partnerschaft" className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black transition-transform hover:-translate-y-0.5">
              <Mail className="size-4" /> info@qwickdesk.de
            </a>
          </div>
        </Reveal>
      </section>
    </main>
  );
}
