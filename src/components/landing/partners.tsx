import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { partnerHost, partnerLogoSrc, type Partner } from "@/lib/site/partners";
import styles from "./landing.module.css";

function Tile({ p, hidden, className }: { p: Partner; hidden?: boolean; className?: string }) {
  return (
    <a
      href={p.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : undefined}
      title={p.name}
      className={cn("group flex shrink-0 items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3", styles.partnerTile, className)}
    >
      <span className="grid h-12 w-20 place-items-center overflow-hidden rounded-xl bg-black/50">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={partnerLogoSrc(p)} alt="" loading="lazy" className="max-h-10 max-w-[72px] object-contain" />
      </span>
      <span className="pr-1 text-sm font-medium text-foreground/85">{p.name}</span>
    </a>
  );
}

/** Endlos laufendes Logo-Band für die Startseite. */
export function PartnerMarquee({ partners }: { partners: Partner[] }) {
  if (!partners.length) return null;
  // Genug Kacheln, damit das Band auch bei wenigen Partnern die Breite füllt
  const base: Partner[] = [];
  while (base.length < 8) base.push(...partners);
  const items = [...base, ...base];
  return (
    <div className={cn("relative overflow-hidden py-3 [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]", styles.marqueeWrap)}>
      <div className={styles.partnerMarquee}>
        {items.map((p, i) => <Tile key={i} p={p} hidden={i >= partners.length} className="mx-2" />)}
      </div>
    </div>
  );
}

/** Große Karte für die Partnerseite. */
export function PartnerCard({ p }: { p: Partner }) {
  return (
    <a
      href={p.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("group flex h-full flex-col rounded-3xl border border-white/[0.08] bg-white/[0.025] p-6", styles.partnerTile)}
    >
      <div className="grid h-36 place-items-center overflow-hidden rounded-2xl bg-black/60">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={partnerLogoSrc(p)} alt={`Logo ${p.name}`} loading="lazy" className="max-h-28 max-w-[80%] object-contain" />
      </div>
      <div className="mt-5 flex items-start justify-between gap-3">
        <h2 className="font-heading text-lg font-semibold">{p.name}</h2>
        <ArrowUpRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#5b9cff]" />
      </div>
      {p.description && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{p.description}</p>}
      <span className="mt-auto pt-4 text-xs text-[#5b9cff]">{partnerHost(p.url)}</span>
    </a>
  );
}
