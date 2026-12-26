"use client";

import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import { useState } from "react";
import { Laptop, Link2, Loader2, LogOut, Trash2, Unlink, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmButton, FormRow } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { Pill } from "@/components/common/page";
import { changePassword, removeAvatar, revokeOtherSessions, revokeSession, unlinkDiscord, updateProfile } from "./actions";

export function AvatarControls({ hasAvatar }: { hasAvatar: boolean }) {
  const [busy, setBusy] = useState(false);
  const { run, pending } = useAction();
  const router = useRouter();
  const upload = async (file: File) => {
    setBusy(true);
    const fd = new FormData();
    fd.set("file", file);
    const res = await fetch("/api/profile/avatar", { method: "POST", body: fd });
    setBusy(false);
    if (!res.ok) return toast.error((await res.json().catch(() => null))?.error ?? t("Upload fehlgeschlagen"));
    toast.success(t("Profilbild aktualisiert"));
    router.refresh();
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" size="sm" asChild>
        <label className="cursor-pointer">
          {busy ? <Loader2 className="animate-spin" /> : <Upload />} {t("Bild hochladen")}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        </label>
      </Button>
      {hasAvatar && <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => removeAvatar({}))}><Trash2 /> {t("Entfernen")}</Button>}
      <span className="self-center text-xs text-muted-foreground">{t("PNG, JPG, WebP oder GIF · max. 2 MB")}</span>
    </div>
  );
}

export function ProfileForm({ firstName, lastName }: { firstName: string | null; lastName: string | null }) {
  const { run, pending } = useAction();
  return (
    <form
      className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); run(() => updateProfile({ firstName: String(fd.get("firstName") ?? "") || undefined, lastName: String(fd.get("lastName") ?? "") || undefined })); }}
    >
      <FormRow label={t("Vorname")} htmlFor="firstName"><Input id="firstName" name="firstName" defaultValue={firstName ?? ""} maxLength={60} /></FormRow>
      <FormRow label={t("Nachname")} htmlFor="lastName"><Input id="lastName" name="lastName" defaultValue={lastName ?? ""} maxLength={60} /></FormRow>
      <Button type="submit" disabled={pending}>{t("Speichern")}</Button>
    </form>
  );
}

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const { run, pending } = useAction();
  const [logoutOthers, setLogoutOthers] = useState(true);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        run(() => changePassword({ current: String(fd.get("current") ?? ""), next: String(fd.get("next") ?? ""), confirm: String(fd.get("confirm") ?? ""), logoutOthers }), { onSuccess: () => form.reset() });
      }}
    >
      {hasPassword && <FormRow label={t("Aktuelles Passwort")} htmlFor="current"><Input id="current" name="current" type="password" autoComplete="current-password" required /></FormRow>}
      {!hasPassword && <input type="hidden" name="current" value="-" />}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormRow label={t("Neues Passwort")} htmlFor="next" hint={t("mind. 10 Zeichen, Buchstaben und Zahlen")}><Input id="next" name="next" type="password" autoComplete="new-password" required minLength={10} /></FormRow>
        <FormRow label={t("Wiederholen")} htmlFor="confirm"><Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10} /></FormRow>
      </div>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={logoutOthers} onCheckedChange={(v) => setLogoutOthers(v === true)} /> {t("Alle anderen Geräte abmelden")}</label>
      <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />} {t("Passwort ändern")}</Button>
    </form>
  );
}

export function DiscordLink({ linked, oauth }: { linked: { id: string; name: string | null } | null; oauth: boolean }) {
  const { run, pending } = useAction();
  if (linked) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          <div className="font-medium">{linked.name ?? t("Verknüpft")}</div>
          <div className="nx-num text-xs text-muted-foreground">ID {linked.id}</div>
        </div>
        <ConfirmButton title={t("Discord-Verknüpfung entfernen?")} description={t("Discord-Befehle können dich danach nicht mehr deinem Konto zuordnen.")} variant="ghost" pending={pending} onConfirm={() => run(() => unlinkDiscord({}))}>
          <Unlink /> {t("Trennen")}
        </ConfirmButton>
      </div>
    );
  }
  return (
    <div className="space-y-3 text-sm text-muted-foreground">
      <p>{t("Mit verknüpftem Discord-Konto erkennt der Bot deine Rechte bei Slash-Befehlen und du kannst dich per Discord anmelden.")}</p>
      {oauth ? (
        <Button variant="secondary" asChild><a href="/api/auth/discord?mode=link"><Link2 /> {t("Discord verknüpfen")}</a></Button>
      ) : (
        <p className="text-xs">{t("Discord-Login ist nicht konfiguriert – die Teamleitung kann deine Discord-ID im Teamprofil hinterlegen.")}</p>
      )}
    </div>
  );
}

export function SessionList({ sessions }: { sessions: { id: string; current: boolean; device: string; ip: string | null; remember: boolean; lastSeen: string; created: string; expires: string }[] }) {
  const { run, pending } = useAction();
  return (
    <div className="space-y-3">
      <ul className="divide-y rounded-lg border">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Laptop className="size-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 text-sm">
                <div className="flex flex-wrap items-center gap-2 font-medium">{s.device} {s.current && <Pill tone="success">{t("Dieses Gerät")}</Pill>} {s.remember && <Pill>{t("angemeldet bleiben")}</Pill>}</div>
                <div className="text-xs text-muted-foreground">{s.ip ?? t("IP unbekannt")} {t("· aktiv")} {s.lastSeen} {t("· seit")} {s.created} {t("· gültig bis")} {s.expires}</div>
              </div>
            </div>
            {!s.current && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => revokeSession({ id: s.id }))}><LogOut /> {t("Abmelden")}</Button>}
          </li>
        ))}
      </ul>
      {sessions.length > 1 && <Button variant="secondary" size="sm" disabled={pending} onClick={() => run(() => revokeOtherSessions({}))}><LogOut /> {t("Alle anderen abmelden")}</Button>}
    </div>
  );
}
