import { cn } from "@/lib/utils";

/**
 * NEXORA-Bildmarke: zwei versetzte Pfeiler, verbunden durch eine Diagonale –
 * „Knoten“ (Nexus) zwischen Team und Community. Funktioniert ab 16 px.
 */
export function LogoMark({ className, title = "NEXORA" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} role="img" aria-label={title} fill="none">
      <rect width="32" height="32" rx="9" fill="#0F1520" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="rgb(148 163 184 / 0.18)" />
      <path d="M10 22.5V9.5" stroke="#EEF1F6" strokeWidth="3" strokeLinecap="round" />
      <path d="M22 22.5V9.5" stroke="#EEF1F6" strokeWidth="3" strokeLinecap="round" />
      <path d="M10.6 10.3 21.4 21.7" stroke="#4F8CFF" strokeWidth="3" strokeLinecap="round" />
      <circle cx="22" cy="9.5" r="2.2" fill="#4F8CFF" />
    </svg>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-[0.14em] text-foreground">NEXORA</span>
          <span className="mt-1 text-[9.5px] font-medium tracking-[0.22em] text-muted-foreground">TEAM SUITE</span>
        </span>
      )}
    </span>
  );
}
