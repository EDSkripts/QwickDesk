"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NavItem, NavSection } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { NAV_ICONS } from "./icons";
import { isNavActive } from "./sidebar";

/** Abschnitte, die in der Menüleiste unter „Mehr“ zusammengefasst werden */
const MORE = ["Musik", "Analytics", "System"];

type Group = { title: string; sections: NavSection[] };

export function navGroups(sections: NavSection[]): { home: NavItem | null; groups: Group[] } {
  const home = sections.find((s) => s.title === "Dashboard")?.items[0] ?? null;
  const groups: Group[] = [];
  const more: NavSection[] = [];
  for (const s of sections) {
    if (s.title === "Dashboard") continue;
    if (MORE.some((m) => t(m) === s.title)) more.push(s);
    else groups.push({ title: s.title, sections: [s] });
  }
  if (more.length) groups.push({ title: t("Mehr"), sections: more });
  return { home, groups };
}

/** Menüleiste: Glas-Pille mit Aufklapp-Menüs je Bereich */
export function TopNav({ sections, badges }: { sections: NavSection[]; badges: Record<string, number> }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const { home, groups } = navGroups(sections);
  const [open, setOpen] = useState<string | null>(null);

  const linkCls = (active: boolean) =>
    cn(
      "relative inline-flex h-9 items-center gap-1 rounded-full px-3.5 font-[family-name:var(--font-wordmark)] text-[13.5px] font-medium tracking-[-0.005em] transition-colors",
      active ? "bg-white/[0.09] text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]" : "text-foreground/60 hover:text-foreground",
    );

  return (
    <nav aria-label={t("Hauptnavigation")} className="hidden items-center gap-0.5 xl:flex">
      {home && (
        <Link href={home.href} className={linkCls(isNavActive(home.href, pathname, search))}>
          {home.label}
        </Link>
      )}
      {groups.map((g) => {
        const items = g.sections.flatMap((s) => s.items);
        const active = items.some((i) => isNavActive(i.href, pathname, search));
        const count = items.reduce((n, i) => n + (i.badge ? badges[i.badge] ?? 0 : 0), 0);
        return (
          <Popover key={g.title} open={open === g.title} onOpenChange={(o) => setOpen(o ? g.title : null)}>
            <PopoverTrigger asChild>
              <button type="button" className={linkCls(active || open === g.title)}>
                {g.title}
                {count > 0 && <span className="ml-0.5 size-1.5 rounded-full bg-brand shadow-[0_0_6px_rgb(var(--accent-glow)/0.8)]" aria-label={t("{0} neu", count)} />}
                <ChevronDown className={cn("size-3.5 opacity-60 transition-transform", open === g.title && "rotate-180")} />
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              sideOffset={14}
              className="mv-pill w-auto min-w-[290px] rounded-[22px] border-0 bg-transparent p-2 shadow-none"
            >
              <div className={cn("grid gap-1", g.sections.length > 1 && "grid-cols-[repeat(auto-fit,minmax(240px,1fr))] sm:min-w-[520px]")}>
                {g.sections.map((s) => (
                  <div key={s.title}>
                    {g.sections.length > 1 && <div className="mv-label px-3 pb-1 pt-2">{s.title}</div>}
                    <ul>
                      {s.items.map((item) => {
                        const Icon = NAV_ICONS[item.icon];
                        const on = isNavActive(item.href, pathname, search);
                        const n = item.badge ? badges[item.badge] ?? 0 : 0;
                        return (
                          <li key={item.href}>
                            <Link
                              href={item.href}
                              onClick={() => setOpen(null)}
                              aria-current={on ? "page" : undefined}
                              className={cn(
                                "group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[13.5px] transition-colors",
                                on ? "bg-white/[0.08] text-foreground" : "text-foreground/70 hover:bg-white/[0.05] hover:text-foreground",
                              )}
                            >
                              {Icon && (
                                <span className="mv-chip grid size-8 shrink-0 place-items-center">
                                  <Icon className="size-4 opacity-80 group-hover:opacity-100" />
                                </span>
                              )}
                              <span className="truncate">{item.label}</span>
                              {item.wip ? <span className="ml-auto shrink-0 rounded-full border border-warning/30 px-1.5 text-[10px] text-warning">{t("In Arbeit")}</span> : n > 0 && <span className="mv-num mv-accent ml-auto rounded-full px-1.5 text-[11px] font-semibold">{n > 99 ? "99+" : n}</span>}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        );
      })}
    </nav>
  );
}
