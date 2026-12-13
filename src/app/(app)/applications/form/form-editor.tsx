"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ConfirmButton, FormDialog, FormRow, NativeSelect } from "@/components/common/form";
import { formObject, useAction } from "@/components/common/use-action";
import { Panel, Pill } from "@/components/common/page";
import { deletePosition, deleteQuestion, moveQuestion, savePosition, saveQuestion } from "../actions";

type Position = { id: string; key: string; name: string; description: string | null; requirements: string | null; discordRoleId: string | null; active: boolean; count: number };
type Question = {
  id: string; label: string; placeholder: string | null; type: "SHORT_TEXT" | "LONG_TEXT" | "NUMBER" | "SELECT"; required: boolean; options: string[];
  minLength: number | null; maxLength: number | null; positionId: string | null; active: boolean;
};
const TYPE_LABEL = { SHORT_TEXT: "Kurzer Text", LONG_TEXT: "Langer Text", NUMBER: "Zahl", SELECT: "Auswahl" } as const;

/** Checkbox-Felder: FormData enthält sie nur, wenn angehakt → explizit als "true"/"" übergeben */
const withBools = (fd: FormData, keys: string[]) => {
  const o = formObject(fd) as Record<string, unknown>;
  for (const k of keys) o[k] = fd.get(k) === "on" ? "true" : "";
  return o;
};

export function FormEditor({ positions, questions }: { positions: Position[]; questions: Question[] }) {
  const { run, pending } = useAction();
  const [pos, setPos] = useState<Position | "new" | null>(null);
  const [q, setQ] = useState<Question | "new" | null>(null);
  const [qType, setQType] = useState<Question["type"]>("SHORT_TEXT");
  const posName = (id: string | null) => (id ? positions.find((p) => p.id === id)?.name ?? "?" : "Alle Positionen");
  const editingPos = pos && pos !== "new" ? pos : null;
  const editingQ = q && q !== "new" ? q : null;

  return (
    <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
      <Panel title="Positionen" description="Wählbar im Discord-Befehl /bewerbung" actions={<Button size="sm" variant="secondary" onClick={() => setPos("new")}><Plus /> Neu</Button>}>
        <ul className="divide-y">
          {positions.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-medium">{p.name} {!p.active && <Pill>inaktiv</Pill>}</div>
                <div className="text-xs text-muted-foreground">{p.key} · {p.count} Bewerbungen{p.discordRoleId && " · Rolle verknüpft"}</div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon-sm" variant="ghost" aria-label="Bearbeiten" onClick={() => setPos(p)}><Pencil /></Button>
                {p.count === 0 && (
                  <ConfirmButton title={`Position „${p.name}“ löschen?`} variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deletePosition({ id: p.id }))}><Trash2 /></ConfirmButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Fragen" description="Reihenfolge = Reihenfolge im Discord-Formular" actions={<Button size="sm" variant="secondary" onClick={() => { setQType("SHORT_TEXT"); setQ("new"); }}><Plus /> Frage</Button>}>
        <ul className="divide-y">
          {questions.map((x, i) => (
            <li key={x.id} className="flex items-center gap-3 py-3">
              <div className="flex flex-col">
                <button aria-label="Nach oben" disabled={i === 0 || pending} onClick={() => run(() => moveQuestion({ id: x.id, dir: "up" }), { refresh: true })} className="text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
                <button aria-label="Nach unten" disabled={i === questions.length - 1 || pending} onClick={() => run(() => moveQuestion({ id: x.id, dir: "down" }))} className="text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {x.label}
                  {x.required && <span className="text-destructive">*</span>}
                  {!x.active && <Pill>inaktiv</Pill>}
                </div>
                <div className="text-xs text-muted-foreground">
                  {TYPE_LABEL[x.type]} · {posName(x.positionId)}{x.type === "SELECT" && ` · ${x.options.join(", ")}`}{x.maxLength && ` · max. ${x.maxLength}`}
                </div>
              </div>
              <Button size="icon-sm" variant="ghost" aria-label="Bearbeiten" onClick={() => { setQType(x.type); setQ(x); }}><Pencil /></Button>
              <ConfirmButton title="Frage löschen?" description="Bereits gegebene Antworten bleiben mit dem Fragetext erhalten." variant="ghost" size="icon-sm" pending={pending} onConfirm={() => run(() => deleteQuestion({ id: x.id }))}><Trash2 /></ConfirmButton>
            </li>
          ))}
          {questions.length === 0 && <li className="py-6 text-center text-sm text-muted-foreground">Noch keine Fragen.</li>}
        </ul>
      </Panel>

      <FormDialog
        key={editingPos?.id ?? "new-pos"} open={!!pos} onOpenChange={(o) => !o && setPos(null)} title={editingPos ? "Position bearbeiten" : "Neue Position"} pending={pending}
        onSubmit={(fd) => run(() => savePosition({ ...withBools(fd, ["active"]), id: editingPos?.id } as never), { onSuccess: () => setPos(null) })}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Name" htmlFor="name"><Input id="name" name="name" defaultValue={editingPos?.name} required maxLength={60} /></FormRow>
          <FormRow label="Schlüssel" htmlFor="key" hint="intern, z. B. supporter"><Input id="key" name="key" defaultValue={editingPos?.key} required pattern="[a-z0-9-]{2,32}" /></FormRow>
        </div>
        <FormRow label="Beschreibung" htmlFor="description"><Input id="description" name="description" defaultValue={editingPos?.description ?? ""} maxLength={300} /></FormRow>
        <FormRow label="Bewerbungskriterien" htmlFor="requirements" hint="Eine Anforderung pro Zeile. Zwischenüberschriften mit # davor, z. B. „# Wünschenswert, aber kein Muss“. Steht ganz oben eine Überschrift, wird sie zum Titel des Kastens."><Textarea id="requirements" name="requirements" defaultValue={editingPos?.requirements ?? ""} maxLength={5000} rows={12} placeholder={"Mindestens 16 Jahre alt\nGute Deutschkenntnisse"} /></FormRow>
        <FormRow label="Discord-Rollen-ID bei Annahme (optional)" htmlFor="discordRoleId"><Input id="discordRoleId" name="discordRoleId" defaultValue={editingPos?.discordRoleId ?? ""} inputMode="numeric" /></FormRow>
        <label className="flex items-center gap-3 text-sm"><Switch name="active" defaultChecked={editingPos?.active ?? true} /> Nimmt Bewerbungen an</label>
      </FormDialog>

      <FormDialog
        key={editingQ?.id ?? "new-q"} open={!!q} onOpenChange={(o) => !o && setQ(null)} title={editingQ ? "Frage bearbeiten" : "Neue Frage"} pending={pending}
        onSubmit={(fd) => run(() => saveQuestion({ ...withBools(fd, ["required", "active"]), id: editingQ?.id } as never), { onSuccess: () => setQ(null) })}
      >
        <FormRow label="Frage (max. 45 Zeichen – Discord-Limit)" htmlFor="label"><Input id="label" name="label" defaultValue={editingQ?.label} required maxLength={45} /></FormRow>
        <FormRow label="Platzhalter" htmlFor="placeholder"><Input id="placeholder" name="placeholder" defaultValue={editingQ?.placeholder ?? ""} maxLength={100} /></FormRow>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Typ" htmlFor="type">
            <NativeSelect id="type" name="type" value={qType} onChange={(e) => setQType(e.target.value as Question["type"])}>
              {Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </NativeSelect>
          </FormRow>
          <FormRow label="Gilt für" htmlFor="positionId">
            <NativeSelect id="positionId" name="positionId" defaultValue={editingQ?.positionId ?? ""}>
              <option value="">Alle Positionen</option>
              {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </NativeSelect>
          </FormRow>
        </div>
        {qType === "SELECT" && (
          <FormRow label="Optionen (kommagetrennt)" htmlFor="options"><Input id="options" name="options" defaultValue={editingQ?.options.join(", ")} required /></FormRow>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormRow label="Min. Zeichen" htmlFor="minLength"><Input id="minLength" name="minLength" type="number" min={0} max={4000} defaultValue={editingQ?.minLength ?? ""} /></FormRow>
          <FormRow label="Max. Zeichen" htmlFor="maxLength"><Input id="maxLength" name="maxLength" type="number" min={1} max={4000} defaultValue={editingQ?.maxLength ?? ""} /></FormRow>
        </div>
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-3 text-sm"><Switch name="required" defaultChecked={editingQ?.required ?? true} /> Pflichtfeld</label>
          <label className="flex items-center gap-3 text-sm"><Switch name="active" defaultChecked={editingQ?.active ?? true} /> Aktiv</label>
        </div>
      </FormDialog>
    </div>
  );
}
