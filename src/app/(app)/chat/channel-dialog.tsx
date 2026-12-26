"use client";

import { useMemo, useState } from "react";
import { t as tt } from "@/lib/i18n";
import { Lock, Users } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { FormDialog, FormRow } from "@/components/common/form";

export type TeamUser = { id: string; name: string; username: string };
export type ChannelForm = { name: string; description: string; private: boolean; memberIds: string[] };

/** Kanal anlegen/bearbeiten – optional privat mit ausgewählten Mitgliedern. */
export function ChannelDialog({ open, onOpenChange, title, initial, team, me, pending, onSubmit }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; pending: boolean;
  initial: ChannelForm; team: TeamUser[]; me: string; onSubmit: (v: ChannelForm) => void;
}) {
  const [isPrivate, setPrivate] = useState(initial.private);
  const [members, setMembers] = useState(() => new Set([...initial.memberIds, me]));
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return team.filter((t) => !s || t.name.toLowerCase().includes(s) || t.username.toLowerCase().includes(s));
  }, [team, q]);
  const toggle = (id: string, on: boolean) => setMembers((prev) => {
    const next = new Set(prev);
    if (on) next.add(id); else next.delete(id);
    next.add(me); // wer den Kanal verwaltet, bleibt immer drin
    return next;
  });

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={title} pending={pending}
      onSubmit={(fd) => onSubmit({
        name: String(fd.get("name") ?? ""), description: String(fd.get("description") ?? ""),
        private: isPrivate, memberIds: isPrivate ? [...members] : [],
      })}>
      <FormRow label="Name" htmlFor="ch-name"><Input id="ch-name" name="name" required maxLength={40} defaultValue={initial.name} placeholder="z. B. support-team" /></FormRow>
      <FormRow label={tt("Beschreibung")} htmlFor="ch-desc"><Input id="ch-desc" name="description" maxLength={200} defaultValue={initial.description} /></FormRow>

      <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
        <Switch checked={isPrivate} onCheckedChange={setPrivate} className="mt-0.5" aria-label={tt("Privater Kanal")} />
        <span>
          <span className="flex items-center gap-1.5 font-medium"><Lock className="size-3.5" /> {tt("Privater Kanal")}</span>
          <span className="block text-xs text-muted-foreground">{tt("Nur die ausgewählten Mitglieder sehen den Kanal und seine Nachrichten. Alle anderen sehen ihn gar nicht.")}</span>
        </span>
      </label>

      {isPrivate && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-medium"><Users className="size-4" /> {tt("Mitglieder")}</span>
            <span className="text-xs text-muted-foreground">{members.size} {tt("ausgewählt")}</span>
          </div>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tt("Teammitglied suchen …")} aria-label={tt("Teammitglied suchen")} className="h-8" />
          <div className="max-h-60 space-y-0.5 overflow-y-auto rounded-lg border p-1">
            {list.map((t) => {
              const self = t.id === me;
              return (
                <label key={t.id} className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-white/[0.04]">
                  <Checkbox checked={members.has(t.id)} disabled={self} onCheckedChange={(v) => toggle(t.id, !!v)} aria-label={tt("{0} als Mitglied", t.name)} />
                  <span className="min-w-0 flex-1 truncate">{t.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{self ? "du" : `@${t.username}`}</span>
                </label>
              );
            })}
            {!list.length && <p className="px-2 py-3 text-center text-xs text-muted-foreground">{tt("Niemand gefunden.")}</p>}
          </div>
        </div>
      )}
    </FormDialog>
  );
}
