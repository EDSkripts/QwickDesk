import Link from "next/link";
import { cn } from "@/lib/utils";

/** Glas-Kachel für das Kachel-Dashboard (Stil maavim.com) */
export function Tile({ label, href, action, className, children }: {
  label?: string; href?: string; action?: React.ReactNode; className?: string; children: React.ReactNode;
}) {
  return (
    <section className={cn("nx-card relative flex flex-col overflow-hidden p-5", href && "nx-hover", className)}>
      {(label || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {label && (href ? <Link href={href} className="mv-label hover:text-foreground">{label}</Link> : <span className="mv-label">{label}</span>)}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Fortschrittsring mit weichem Leuchten */
export function Ring({ value, size = 120, stroke = 9, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const v = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id="mv-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--accent-from)" }} />
            <stop offset="100%" style={{ stopColor: "var(--accent-to)" }} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#mv-ring)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)}
          style={{ filter: "drop-shadow(0 0 8px rgb(var(--accent-glow) / 0.55))", transition: "stroke-dashoffset 0.8s cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Schmale Balken (z. B. Tickets pro Tag); der letzte Balken leuchtet */
export function MiniBars({ data, height = 96 }: { data: { label: string; value: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-1.5" style={{ height }}>
      {data.map((d, i) => {
        const last = i === data.length - 1;
        return (
          <div key={d.label} className="flex h-full flex-1 flex-col justify-end" title={`${d.label}: ${d.value}`}>
            <div
              className={cn("w-full rounded-full", last ? "mv-accent mv-accent-glow" : d.value ? "bg-white/30" : "bg-white/[0.08]")}
              style={{ height: `${Math.max(6, (d.value / max) * 100)}%` }}
            />
          </div>
        );
      })}
    </div>
  );
}

/** Waagerechter Fortschrittsbalken */
export function Meter({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-white/[0.08]", className)}>
      <div className="mv-accent h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
