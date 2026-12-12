import Image from "next/image";
import { cn } from "@/lib/utils";

export const BRAND_NAME = "Maavim Modding Team";

/** Bildmarke (für Discord-Vorschauen): public/brand/mm-logo.png. */
export function LogoMark({ className, title = BRAND_NAME }: { className?: string; title?: string }) {
  return <Image src="/brand/mm-logo.png" alt={title} width={64} height={64} priority className={cn("size-8 object-contain", className)} />;
}

/** Diagonaler Lichtstreifen aus dem Logo – rein dekorativ. */
export function Streak({ className, animate = false }: { className?: string; animate?: boolean }) {
  return <span aria-hidden className={cn("mv-streak", animate && "mv-streak-animate", className)} />;
}

/**
 * Schriftzug wie im Logo: „maavim“ klein, rund und fett (Montserrat Alternates),
 * darunter die weit gesperrte Unterzeile, rechts der feine Lichtstreifen.
 */
export function Logo({ className, tagline = "modding team", size = "sm" }: { className?: string; tagline?: string | null; size?: "sm" | "lg" | "xl" }) {
  const s = {
    sm: { word: "text-[22px]", tag: "text-[7.5px] mt-[5px]", streak: "-right-2 -top-2 h-11" },
    lg: { word: "text-5xl", tag: "text-[11px] mt-3", streak: "-right-5 -top-6 h-28" },
    xl: { word: "text-7xl sm:text-8xl", tag: "text-xs sm:text-sm mt-5", streak: "-right-8 -top-14 h-56 sm:h-64" },
  }[size];
  return (
    <span className={cn("relative inline-flex flex-col items-center", className)} aria-label={BRAND_NAME}>
      <span className={cn("mv-wordmark", s.word)}>maavim</span>
      {tagline && <span className={cn("mv-tagline pl-[0.55em]", s.tag)}>{tagline}</span>}
      <Streak className={s.streak} animate={size !== "sm"} />
    </span>
  );
}
