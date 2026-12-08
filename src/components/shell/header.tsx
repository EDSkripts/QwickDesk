"use client";

import Link from "next/link";
import { Suspense, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, LogOut, Menu, Settings, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/common/user-avatar";
import type { NavSection } from "@/lib/navigation";
import { fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/app/(auth)/actions";
import { markAllNotificationsRead, markNotificationRead } from "@/app/(app)/notifications/actions";
import { SidebarBrand, SidebarNav } from "./sidebar";

type HeaderUser = { id: string; displayName: string; email: string; roleName: string; roleColor: string; hasAvatar: boolean };
type Notif = { id: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string };

export function Header({ user, sections, badges, notifications }: { user: HeaderUser; sections: NavSection[]; badges: Record<string, number>; notifications: Notif[] }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="nx-glass sticky top-0 z-30 flex h-16 items-center gap-3 border-b px-4 sm:px-6 lg:px-8">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Navigation öffnen">
        <Menu />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[280px] gap-0 border-sidebar-border bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SidebarBrand />
          <div className="overflow-y-auto">
            <Suspense>
              <SidebarNav sections={sections} badges={badges} onNavigate={() => setOpen(false)} />
            </Suspense>
          </div>
        </SheetContent>
      </Sheet>

      <div className="flex-1" />

      <NotificationBell notifications={notifications} unread={badges.notifications ?? 0} />

      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-3 rounded-full py-1 pl-1 pr-1 outline-none transition-colors hover:bg-white/[0.04] sm:pr-3">
          <UserAvatar userId={user.id} name={user.displayName} hasAvatar={user.hasAvatar} className="size-8" />
          <span className="hidden text-left leading-tight sm:block">
            <span className="block text-sm font-medium">{user.displayName}</span>
            <span className="block text-[11px] text-muted-foreground">{user.roleName}</span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="font-normal">
            <div className="text-sm font-medium">{user.displayName}</div>
            <div className="truncate text-xs text-muted-foreground">{user.email}</div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/profile">
              <UserRound /> Mein Profil
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/profile#sessions">
              <Settings /> Sessions & Sicherheit
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => logoutAction()}>
            <LogOut /> Abmelden
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

function NotificationBell({ notifications, unread }: { notifications: Notif[]; unread: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-full" aria-label="Benachrichtigungen">
          <Bell />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-brand ring-2 ring-background" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="text-sm font-medium">Benachrichtigungen</span>
          {unread > 0 && (
            <button
              disabled={pending}
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => start(async () => { await markAllNotificationsRead({}); router.refresh(); })}
            >
              Alle als gelesen markieren
            </button>
          )}
        </div>
        <ul className="max-h-[380px] overflow-y-auto">
          {notifications.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted-foreground">Keine Benachrichtigungen</li>}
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
          Alle anzeigen
        </Link>
      </PopoverContent>
    </Popover>
  );
}
