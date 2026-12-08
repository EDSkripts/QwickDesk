import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions, kicker }: { title: string; description?: string; actions?: React.ReactNode; kicker?: string }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {kicker && <p className="nx-kicker mb-1.5">{kicker}</p>}
        <h1 className="text-2xl font-semibold tracking-[-0.03em] sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, description, actions, children, className, bodyClassName }: {
  title?: string; description?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string;
}) {
  return (
    <section className={cn("nx-card", className)}>
      {(title || actions) && (
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div>
            {title && <h2 className="text-[15px] font-medium">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function StatCard({ label, value, hint, icon: Icon, href, tone = "default" }: {
  label: string; value: React.ReactNode; hint?: string; icon?: LucideIcon; href?: string; tone?: "default" | "brand" | "success" | "warning" | "danger";
}) {
  const toneCls = { default: "text-muted-foreground", brand: "text-brand", success: "text-success", warning: "text-warning", danger: "text-destructive" }[tone];
  const inner = (
    <div className="nx-card nx-hover group h-full p-5">
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-muted-foreground">{label}</span>
        {Icon && <Icon className={cn("size-4", toneCls)} />}
      </div>
      <div className="nx-num mt-3 text-[28px] font-semibold leading-none tracking-[-0.03em]">{value}</div>
      {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
  return href ? <Link href={href} className="block">{inner}</Link> : inner;
}

export function EmptyState({ icon: Icon, title, description, action }: { icon?: LucideIcon; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {Icon && (
        <span className="mb-4 grid size-11 place-items-center rounded-xl border bg-secondary/60">
          <Icon className="size-5 text-muted-foreground" />
        </span>
      )}
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const TONES = {
  neutral: "bg-white/[0.06] text-foreground/80 border-white/10",
  brand: "bg-brand/12 text-[#8db4ff] border-brand/25",
  success: "bg-success/12 text-success border-success/25",
  warning: "bg-warning/12 text-warning border-warning/25",
  danger: "bg-destructive/12 text-destructive border-destructive/25",
  violet: "bg-violet-500/12 text-violet-300 border-violet-400/25",
} as const;
export type Tone = keyof typeof TONES;

export function Pill({ tone = "neutral", children, className, dot }: { tone?: Tone; children: React.ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-[11.5px] font-medium", TONES[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export const STATUS_TONES: Record<string, Tone> = {
  OPEN: "brand", IN_PROGRESS: "warning", WAITING: "violet", CLOSED: "neutral", ARCHIVED: "neutral",
  NEW: "brand", IN_REVIEW: "warning", INTERVIEW: "violet", ACCEPTED: "success", REJECTED: "danger", ON_HOLD: "neutral",
  DONE: "success", CANCELLED: "neutral", ACTIVE: "success", AWAY: "warning", INACTIVE: "neutral", LEFT: "danger",
  PENDING: "warning", APPROVED: "success", LOW: "neutral", NORMAL: "brand", HIGH: "warning", URGENT: "danger",
  PLANNED: "brand", CONFIRMED: "success", DECLINED: "danger", TENTATIVE: "violet", SENT: "success", FAILED: "danger", DEAD: "danger", SKIPPED: "neutral", PROCESSING: "warning",
  INFO: "brand", SUCCESS: "success", WARNING: "warning", ERROR: "danger", SECURITY: "violet",
};

export function StatusPill({ status, label }: { status: string; label: string }) {
  return <Pill tone={STATUS_TONES[status] ?? "neutral"} dot>{label}</Pill>;
}

export function Field({ label, children, hint, className }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground/80">{hint}</p>}
    </div>
  );
}
