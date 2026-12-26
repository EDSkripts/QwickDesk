"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/brand/logo";
import type { NavSection } from "@/lib/navigation";
import { NAV_ICONS } from "./icons";

export function isNavActive(href: string, pathname: string, search: URLSearchParams) {
  const [path, query] = href.split("?");
  if (query) {
    const q = new URLSearchParams(query);
    return pathname === path && [...q.entries()].every(([k, v]) => search.get(k) === v);
  }
  if (path === "/team") return pathname === "/team" || /^\/team\/(?!departments|roles|absences)[^/]+$/.test(pathname);
  if (path === "/tickets") return pathname.startsWith("/tickets") && !search.get("view");
  if (path === "/applications") return (pathname === "/applications" && !search.get("status")) || /^\/applications\/(?!form)[^/]+$/.test(pathname);
  if (path === "/discord") return pathname === "/discord";
  return pathname === path || pathname.startsWith(path + "/");
}

export function SidebarNav({ sections, badges, onNavigate }: { sections: NavSection[]; badges: Record<string, number>; onNavigate?: () => void }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  return (
    <nav className="flex flex-col gap-5 px-3 pb-6">
      {sections.map((section) => (
        <div key={section.title}>
          <button
            type="button"
            onClick={() => setCollapsed((c) => ({ ...c, [section.title]: !c[section.title] }))}
            className="group flex w-full items-center justify-between px-2.5 pb-1.5 text-[10.5px] font-semibold tracking-[0.14em] text-muted-foreground/70 uppercase transition-colors hover:text-muted-foreground"
          >
            {section.title}
            <ChevronDown className={cn("size-3 opacity-0 transition group-hover:opacity-100", collapsed[section.title] && "-rotate-90")} />
          </button>
          {!collapsed[section.title] && (
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                const active = isNavActive(item.href, pathname, search);
                const count = item.badge ? badges[item.badge] : 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13.5px] text-sidebar-foreground/80 transition-colors",
                        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                        active && "bg-sidebar-accent text-sidebar-accent-foreground",
                      )}
                    >
                      {active && <span className="absolute inset-y-2 left-0 w-[2px] rounded-full bg-brand" />}
                      {Icon && <Icon className={cn("size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground", active && "text-brand")} />}
                      <span className="truncate">{item.label}</span>
                      {item.wip ? <span className="ml-auto shrink-0 rounded-full border border-warning/30 px-1.5 text-[10px] text-warning">{t("In Arbeit")}</span> : count > 0 && (
                        <span className="nx-num ml-auto rounded-full bg-white/[0.06] px-1.5 py-px text-[11px] font-medium text-foreground/80">
                          {count > 99 ? "99+" : count}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ))}
    </nav>
  );
}

export function SidebarBrand() {
  return (
    <Link href="/dashboard" className="flex h-16 shrink-0 items-center px-5">
      <Logo />
    </Link>
  );
}
