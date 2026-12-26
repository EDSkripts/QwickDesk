"use client";

import { useMemo, useState } from "react";
import { t } from "@/lib/i18n";
import { Lock, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialogTrigger, FormDialog, FormRow } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { Pill } from "@/components/common/page";
import { cn } from "@/lib/utils";
import { deleteRole, saveRole, setRolePermissions } from "./actions";

type Role = {
  id: string; name: string; description: string | null; color: string; position: number; isSystem: boolean; discordRoleId: string | null;
  userCount: number; permissions: string[]; editable: boolean;
};
type Group = { group: string; items: { key: string; label: string; grantable: boolean }[] };

export function RolesManager({ roles, groups, maxPosition }: { roles: Role[]; groups: Group[]; maxPosition: number }) {
  const [selectedId, setSelectedId] = useState(roles.find((r) => r.editable)?.id ?? roles[0]?.id);
  const selected = roles.find((r) => r.id === selectedId) ?? roles[0];

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <div className="nx-card h-fit p-2">
        <div className="flex items-center justify-between px-3 py-2">
          <span className="text-xs font-medium text-muted-foreground">{roles.length} {t("Rollen")}</span>
          <RoleDialog maxPosition={maxPosition} />
        </div>
        <ul className="space-y-0.5">
          {roles.map((r) => (
            <li key={r.id}>
              <button
                onClick={() => setSelectedId(r.id)}
                className={cn("flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-white/[0.03]", selected?.id === r.id && "bg-white/[0.05]")}
              >
                <span className="size-2.5 rounded-full" style={{ background: r.color }} />
                <span className="flex-1 truncate">{r.name}</span>
                {!r.editable && <Lock className="size-3 text-muted-foreground" />}
                <span className="nx-num text-xs text-muted-foreground">{r.userCount}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {selected && <RoleDetail key={selected.id} role={selected} groups={groups} maxPosition={maxPosition} />}
    </div>
  );
}

function RoleDetail({ role, groups, maxPosition }: { role: Role; groups: Group[]; maxPosition: number }) {
  const [perms, setPerms] = useState(new Set(role.permissions));
  const { run, pending } = useAction();
  const isOwner = role.position >= 1000;
  const dirty = useMemo(() => perms.size !== role.permissions.length || role.permissions.some((p) => !perms.has(p)), [perms, role.permissions]);

  const toggle = (key: string, on: boolean) => setPerms((prev) => { const n = new Set(prev); if (on) n.add(key); else n.delete(key); return n; });

  return (
    <div className="nx-card">
      <div className="flex flex-col gap-4 border-b p-5 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="size-3 rounded-full" style={{ background: role.color }} />
            <h2 className="text-lg font-semibold">{role.name}</h2>
            <Pill>{t("Rang")} {role.position}</Pill>
            {role.discordRoleId && <Pill tone="violet">{t("Discord verknüpft")}</Pill>}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{role.description || t("Keine Beschreibung")}</p>
        </div>
        {role.editable && (
          <div className="flex gap-2">
            <RoleDialog role={role} maxPosition={maxPosition} />
            <ConfirmDialogTrigger
              title={t("Rolle „{0}“ löschen?", role.name)}
              description={role.userCount ? t("Die Rolle ist noch Benutzern zugewiesen und kann erst gelöscht werden, wenn sie niemand mehr hat.") : t("Diese Aktion kann nicht rückgängig gemacht werden.")}
              confirmLabel={t("Löschen")}
              onConfirm={() => run(() => deleteRole({ id: role.id }))}
            >
              <Button variant="outline" size="icon" className="rounded-full" aria-label={t("Rolle löschen")}><Trash2 /></Button>
            </ConfirmDialogTrigger>
          </div>
        )}
      </div>

      {isOwner ? (
        <p className="p-6 text-sm text-muted-foreground">{t("Die Owner-Rolle besitzt immer sämtliche Rechte und ist geschützt.")}</p>
      ) : (
        <>
          <div className="grid gap-x-8 gap-y-6 p-5 md:grid-cols-2">
            {groups.map((g) => (
              <div key={g.group}>
                <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.group}</h3>
                <ul className="space-y-1">
                  {g.items.map((p) => {
                    const disabled = !role.editable || (!p.grantable && !perms.has(p.key));
                    return (
                      <li key={p.key}>
                        <label className={cn("flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-white/[0.02]", disabled && "cursor-not-allowed opacity-50")}>
                          <span>{p.label}</span>
                          <Switch checked={perms.has(p.key)} disabled={disabled} onCheckedChange={(v) => toggle(p.key, v)} />
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
          {role.editable && (
            <div className="sticky bottom-0 flex items-center justify-between gap-3 rounded-b-2xl border-t bg-card/95 px-5 py-3 backdrop-blur">
              <span className="text-xs text-muted-foreground">{perms.size} {t("Rechte aktiv")}{dirty && t(" · ungespeicherte Änderungen")}</span>
              <Button disabled={!dirty || pending} onClick={() => run(() => setRolePermissions({ roleId: role.id, permissions: [...perms] }))} className="rounded-full">
                <Save /> {t("Speichern")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function RoleDialog({ role, maxPosition }: { role?: Role; maxPosition: number }) {
  const [open, setOpen] = useState(false);
  const { run, pending } = useAction();
  return (
    <>
      {role ? (
        <Button variant="outline" className="rounded-full" onClick={() => setOpen(true)}><Pencil /> {t("Bearbeiten")}</Button>
      ) : (
        <Button size="icon-sm" variant="ghost" onClick={() => setOpen(true)} aria-label={t("Neue Rolle")}><Plus /></Button>
      )}
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={role ? t("Rolle bearbeiten") : t("Neue Rolle")}
        pending={pending}
        onSubmit={(fd) => run(() => saveRole({ ...(formObject(fd) as object), id: role?.id } as never), { onSuccess: () => setOpen(false) })}
      >
        <FormRow label="Name *"><Input name="name" required defaultValue={role?.name} /></FormRow>
        <FormRow label={t("Beschreibung")}><Textarea name="description" rows={2} defaultValue={role?.description ?? ""} /></FormRow>
        <div className="grid gap-4 sm:grid-cols-3">
          <FormRow label={t("Farbe")}><Input type="color" name="color" defaultValue={role?.color ?? "#64748b"} className="h-9 p-1" /></FormRow>
          <FormRow label={t("Rang")} hint={t("0–{0}, höher = mächtiger", maxPosition)}>
            <Input type="number" name="position" min={0} max={maxPosition} defaultValue={role?.position ?? Math.min(100, maxPosition)} required />
          </FormRow>
          <FormRow label={t("Discord-Rollen-ID")}><Input name="discordRoleId" inputMode="numeric" defaultValue={role?.discordRoleId ?? ""} /></FormRow>
        </div>
      </FormDialog>
    </>
  );
}
