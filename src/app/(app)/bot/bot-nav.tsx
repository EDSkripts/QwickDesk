"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { usePathname } from "next/navigation";
import {
  AudioLines, Cable, ChartNoAxesColumn, Gavel, HandHeart, Headphones, LayoutGrid, MousePointerClick, PanelsTopLeft, Radio, RefreshCcw,
  ScanFace, ShieldExclamationPoint, SquareTerminal, Ticket, UserPlus, Vote, Workflow, ScrollText, Bug, Sparkles, BookOpen, Lightbulb, Star, ImagePlay, Music, ClipboardList, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  AudioLines, Cable, ChartNoAxesColumn, Gavel, HandHeart, Headphones, LayoutGrid, MousePointerClick, PanelsTopLeft, Radio, RefreshCcw,
  ScanFace, ShieldExclamationPoint, SquareTerminal, Ticket, UserPlus, Vote, Workflow, ScrollText, Bug, Sparkles, BookOpen, Lightbulb, Star, ImagePlay, Music, ClipboardList,
};

export type BotNavItem = { href: string; label: string; icon: string; enabled?: boolean; wip?: boolean };

export function BotIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? LayoutGrid;
  return <Icon className={className} />;
}

export function BotNav({ core, modules }: { core: BotNavItem[]; modules: BotNavItem[] }) {
  const pathname = usePathname();
  const item = (it: BotNavItem) => {
    const active = it.href === "/bot" ? pathname === "/bot" : pathname === it.href || pathname.startsWith(it.href + "/");
    return (
      <li key={it.href}>
        <Link
          href={it.href}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-white/[0.04] hover:text-foreground",
            active && "bg-white/[0.06] text-foreground",
          )}
        >
          <BotIcon name={it.icon} className={cn("size-3.5 shrink-0", active && "text-brand")} />
          <span className="truncate">{it.label}</span>
          {it.wip ? (
            <span className="ml-auto shrink-0 rounded-full border border-warning/30 px-1.5 text-[10px] text-warning">{t("In Arbeit")}</span>
          ) : it.enabled !== undefined && (
            <span className={cn("ml-auto size-1.5 shrink-0 rounded-full", it.enabled ? "bg-success" : "bg-white/15")} title={it.enabled ? t("Aktiv") : t("Inaktiv")} />
          )}
        </Link>
      </li>
    );
  };
  return (
    <nav className="space-y-4 text-sm">
      <ul className="space-y-0.5">{core.map(item)}</ul>
      <div>
        <div className="px-2.5 pb-1.5 text-[10.5px] font-semibold tracking-[0.14em] text-muted-foreground/70 uppercase">{t("Module")}</div>
        <ul className="space-y-0.5">{modules.map(item)}</ul>
      </div>
    </nav>
  );
}
