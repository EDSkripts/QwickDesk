import Image from "next/image";
import { cn } from "@/lib/utils";

export const BRAND_NAME = "Maavim Modding Team";

/** Bildmarke: das Maavim-Modding-„M“ (public/brand/mm-logo.png, transparent). */
export function LogoMark({ className, title = BRAND_NAME }: { className?: string; title?: string }) {
  return <Image src="/brand/mm-logo.png" alt={title} width={64} height={64} priority className={cn("size-8 object-contain", className)} />;
}

/**
 * Schriftzug im Stil von maavim-modding.com: Plus Jakarta Sans,
 * „MAAVIM“ fett und gesperrt, darunter „MODDING TEAM“ klein und weit gesperrt.
 */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="font-brand grid gap-[0.3rem] leading-none" aria-label={BRAND_NAME}>
          <span className="text-[15px] font-extrabold tracking-[0.12em] text-[#f3f7ff]">MAAVIM</span>
          <span className="text-[8px] font-semibold tracking-[0.46em] text-[#aab5c5]">MODDING TEAM</span>
        </span>
      )}
    </span>
  );
}
