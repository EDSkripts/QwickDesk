import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { PageHeader, Panel, Pill } from "@/components/common/page";
import { UserAvatar } from "@/components/common/user-avatar";
import { fmtDateTime, fmtRelative } from "@/lib/format";
import { sp, type PageArgs } from "@/lib/types";
import { parseTheme } from "@/lib/theme";
import { ThemePicker } from "./theme-picker";
import { AvatarControls, DiscordLink, PasswordForm, ProfileForm, SessionList } from "./profile-client";

export const metadata: Metadata = { get title() { return t("Mein Profil"); } };

/** grobe, lesbare Gerätebeschreibung aus dem User-Agent */
function device(ua: string | null) {
  if (!ua) return t("Unbekanntes Gerät");
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return `${browser}${os ? ` · ${os}` : ""}`;
}

export default async function ProfilePage({ searchParams }: PageArgs) {
  const discordResult = sp(await searchParams, "discord");
  const user = await requireUser();
  const [u, sessions] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: user.id }, include: { role: true, member: { include: { department: true } } } }),
    db.session.findMany({ where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: "desc" } }),
  ]);
  const oauth = process.env.DISCORD_OAUTH_ENABLED === "true" && !!process.env.DISCORD_CLIENT_ID && !!process.env.DISCORD_CLIENT_SECRET;

  return (
    <>
      <PageHeader kicker={t("Persönlich")} title={t("Mein Profil")} description={t("Persönliche Daten, Anmeldung und aktive Sitzungen.")} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={t("Profil")}>
          <div className="mb-5 flex items-center gap-4">
            <UserAvatar userId={u.id} name={user.displayName} hasAvatar={!!u.avatarPath} className="size-16 text-lg" />
            <div className="min-w-0">
              <div className="font-semibold">{user.displayName}</div>
              <div className="text-sm text-muted-foreground">@{u.username} · {u.email}</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Pill><span className="size-1.5 rounded-full" style={{ background: u.role.color }} />{u.role.name}</Pill>
                {u.member?.department && <Pill>{u.member.department.name}</Pill>}
              </div>
            </div>
          </div>
          <AvatarControls hasAvatar={!!u.avatarPath} />
          <div className="mt-5 border-t pt-5"><ProfileForm firstName={u.firstName} lastName={u.lastName} /></div>
          <p className="mt-4 text-xs text-muted-foreground">{t("E-Mail, Benutzername und Rolle ändert die Teamleitung. Letzte Anmeldung:")} {u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "—"}</p>
        </Panel>

        <div className="space-y-5">
          <Panel title={t("Passwort ändern")}><PasswordForm hasPassword={!!u.passwordHash} /></Panel>
          <Panel title={t("Discord-Konto")}>
            {discordResult === "taken" && <p className="mb-3 rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs text-warning">{t("Dieses Discord-Konto ist bereits mit einem anderen Benutzer verknüpft.")}</p>}
            {discordResult === "linked" && <p className="mb-3 rounded-lg border border-success/30 bg-success/5 p-3 text-xs text-success">{t("Discord-Konto erfolgreich verknüpft.")}</p>}
            <DiscordLink linked={u.discordId ? { id: u.discordId, name: u.discordName } : null} oauth={oauth} />
          </Panel>
        </div>

        <div id="design" className="scroll-mt-24 xl:col-span-2">
          <Panel title={t("Farbverlauf")} description={t("Wähle deine Akzentfarben: Buttons, Ringe, Hervorhebungen und der Kalender übernehmen den Verlauf.")}>
            <ThemePicker initial={parseTheme(u.theme)} />
          </Panel>
        </div>

        <div id="sessions" className="scroll-mt-24 xl:col-span-2">
          <Panel title={t("Aktive Sitzungen")} description={t("Melde Geräte ab, die du nicht kennst oder nicht mehr verwendest.")}>
            <SessionList
              sessions={sessions.map((s) => ({
                id: s.id, current: s.id === user.sessionId, device: device(s.userAgent), ip: s.ip, remember: s.remember,
                lastSeen: fmtRelative(s.lastSeenAt), created: fmtDateTime(s.createdAt), expires: fmtDateTime(s.expiresAt),
              }))}
            />
          </Panel>
        </div>
      </div>
    </>
  );
}
