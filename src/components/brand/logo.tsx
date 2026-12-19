import Image from "next/image";
import { cn } from "@/lib/utils";

export const BRAND_NAME = "QwickDesk";
export const BRAND_TAGLINE = "community bot";

/** Bildmarke (Waben-Kugel mit Q): public/brand/qwickdesk-zeichen.png, transparent. */
export function LogoMark({ className, title = BRAND_NAME }: { className?: string; title?: string }) {
  return <Image src="/brand/qwickdesk-zeichen.png" alt={title} width={128} height={128} priority className={cn("size-8 object-contain", className)} />;
}

/** Dekorativer Lichtstreifen – wird noch von älteren Ansichten genutzt. */
export function Streak({ className, animate = false }: { className?: string; animate?: boolean }) {
  return <span aria-hidden className={cn("mv-streak", animate && "mv-streak-animate", className)} />;
}

/** Schriftzug „QwickDesk“ ohne Bildmarke (z. B. in der Kopfzeile). */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("mv-wordmark tracking-[-0.02em]", className)}>
      Qwick<span className="text-[#5b9cff]">Desk</span>
    </span>
  );
}

/** Logo: Bildmarke über dem Schriftzug, darunter die gesperrte Unterzeile. */
export function Logo({ className, tagline = BRAND_TAGLINE, size = "sm" }: { className?: string; tagline?: string | null; size?: "sm" | "lg" | "xl" }) {
  // Klein (Kopfzeile, Seitenleiste): Bildmarke links, Schriftzug rechts
  if (size === "sm") {
    return (
      <span className={cn("inline-flex items-center gap-2.5", className)} aria-label={BRAND_NAME}>
        <LogoMark className="size-9" />
        <span className="flex flex-col items-start">
          <Wordmark className="text-[19px]" />
          {tagline && <span className="mv-tagline mt-[4px] text-[7px]">{tagline}</span>}
        </span>
      </span>
    );
  }
  const s = {
    sm: { mark: "size-9", word: "text-[20px]", tag: "text-[7.5px] mt-[5px]", gap: "gap-1" },
    lg: { mark: "size-20", word: "text-4xl", tag: "text-[11px] mt-2.5", gap: "gap-2" },
    xl: { mark: "size-32 sm:size-40", word: "text-6xl sm:text-7xl", tag: "text-xs sm:text-sm mt-4", gap: "gap-3" },
  }[size];
  return (
    <span className={cn("relative inline-flex flex-col items-center", s.gap, className)} aria-label={BRAND_NAME}>
      <LogoMark className={s.mark} />
      <Wordmark className={s.word} />
      {tagline && <span className={cn("mv-tagline pl-[0.55em]", s.tag)}>{tagline}</span>}
    </span>
  );
}
