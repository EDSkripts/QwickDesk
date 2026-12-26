"use client";

import Link from "next/link";
import { t } from "@/lib/i18n";
import { Suspense, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, LogOut, Menu, Palette, Settings, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/common/user-avatar";
import { Logo } from "@/components/brand/logo";
import type { NavSection } from "@/lib/navigation";
import { fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/app/(auth)/actions";
import { markAllNotificationsRead, markNotificationRead } from "@/app/(app)/notifications/actions";
import { LanguageSwitch } from "@/components/common/language-switch";
import { SidebarBrand, SidebarNav } from "./sidebar";
import { TopNav } from "./top-nav";

type HeaderUser = { id: string; displayName: string; email: string; roleName: string; roleColor: string; hasAvatar: boolean };
type Notif = { id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string };

export function Header({ user, sections, badges, notifications }: { user: HeaderUser; sections: NavSection[]; badges: Record<string, number>; notifications: Notif[] }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="mv-pill mx-auto flex h-14 w-full max-w-[1400px] items-center gap-2 pl-5 pr-2">
        <Button variant="ghost" size="icon" className="-ml-2 xl:hidden" onClick={() => setOpen(true)} aria-label={t("Navigation öffnen")}>
          <Menu />
        </Button>
        <Link href="/dashboard" className="mr-3 shrink-0" aria-label={t("Zur Übersicht")}>
          <Logo tagline={null} />
        </Link>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="left" className="w-[290px] gap-0 border-sidebar-border bg-sidebar p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SidebarBrand />
            {/* Auf dem Handy ist oben kein Platz für den Umschalter */}
            <div className="px-4 pb-3 sm:hidden"><LanguageSwitch /></div>
            <div className="overflow-y-auto">
              <Suspense>
                <SidebarNav sections={sections} badges={badges} onNavigate={() => setOpen(false)} />
              </Suspense>
            </div>
          </SheetContent>
        </Sheet>

        <Suspense>
          <TopNav sections={sections} badges={badges} />
        </Suspense>

        <div className="flex-1" />

        <LanguageSwitch className="mr-1 hidden sm:inline-flex" />
        <NotificationBell notifications={notifications} unread={badges.notifications ?? 0} />

        <DropdownMenu>
          <DropdownMenuTrigger className="mv-chip flex items-center gap-2.5 py-1 pl-1 pr-1 outline-none transition-colors hover:bg-white/[0.1] sm:pr-3.5">
            <UserAvatar userId={user.id} name={user.displayName} hasAvatar={user.hasAvatar} className="size-8" />
            <span className="hidden text-left leading-tight sm:block">
              <span className="block font-[family-name:var(--font-wordmark)] text-[13px] font-medium">{user.displayName}</span>
              <span className="block text-[10.5px] text-muted-foreground">{user.roleName}</span>
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={12} className="w-60 rounded-2xl p-1.5">
            <DropdownMenuLabel className="font-normal">
              <div className="text-sm font-medium">{user.displayName}</div>
              <div className="truncate text-xs text-muted-foreground">{user.email}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/profile">
                <UserRound /> {t("Mein Profil")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/profile#design">
                <Palette /> {t("Farben anpassen")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/profile#sessions">
                <Settings /> {t("Sessions & Sicherheit")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => logoutAction()}>
              <LogOut /> {t("Abmelden")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

function NotificationBell({ notifications, unread }: { notifications: Notif[]; unread: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="mv-chip relative size-10 hover:bg-white/[0.1]" aria-label={t("Benachrichtigungen")}>
          <Bell />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-brand ring-2 ring-background" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={12} className="w-[360px] rounded-2xl p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="text-sm font-medium">{t("Benachrichtigungen")}</span>
          {unread > 0 && (
            <button
              disabled={pending}
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => start(async () => { await markAllNotificationsRead({}); router.refresh(); })}
            >
              {t("Alle als gelesen markieren")}
            </button>
          )}
        </div>
        <ul className="max-h-[380px] overflow-y-auto">
          {notifications.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted-foreground">{t("Keine Benachrichtigungen")}</li>}
          {notifications.map((n) => (
            <li key={n.id}>
              <Link
                href={n.link ?? "/notifications"}
                onClick={() => !n.readAt && start(async () => { await markNotificationRead({ id: n.id }); })}
                className="flex gap-3 border-b border-border/60 px-4 py-3 transition-colors last:border-0 hover:bg-white/[0.03]"
              >
                <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-brand")} />
                <span className="min-w-0">
                  <span className="block text-sm">{n.title}</span>
                  {n.body && <span className="line-clamp-2 block text-xs text-muted-foreground">{n.body}</span>}
                  <span className="mt-1 block text-[11px] text-muted-foreground/70">{fmtRelative(n.createdAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/notifications" className="block border-t px-4 py-2.5 text-center text-xs text-muted-foreground hover:text-foreground">
          {t("Alle anzeigen")}
        </Link>
      </PopoverContent>
    </Popover>
  );
}
