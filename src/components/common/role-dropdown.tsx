"use client";

import { useMemo, useState } from "react";
import { t } from "@/lib/i18n";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type DropdownRole = { id: string; name: string; color: string };

const dot = (color: string) => (color && color !== "#000000" ? color : "rgba(255,255,255,.35)");

/**
 * Rollenauswahl als Dropdown: Suchfeld, scrollbare Liste, Mehrfach- oder Einfachauswahl.
 * Optional `name` → versteckte Eingabefelder für klassische Formulare (FormData).
 */
export function RoleDropdown({
  roles, value, onChange, multiple = true, none = t("— keine —"), placeholder = t("Rollen auswählen …"), name, id,
}: {
  roles: DropdownRole[];
  value: string[];
  onChange?: (v: string[]) => void;
  multiple?: boolean;
  none?: string;
  placeholder?: string;
  name?: string;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [inner, setInner] = useState(value);
  const selected = onChange ? value : inner;
  const set = (v: string[]) => (onChange ? onChange(v) : setInner(v));

  const byId = useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? roles.filter((r) => r.name.toLowerCase().includes(s) || r.id.includes(s)) : roles;
  }, [roles, q]);

  const toggle = (rid: string) => {
    if (!multiple) {
      set(selected[0] === rid ? [] : [rid]);
      setOpen(false);
      return;
    }
    set(selected.includes(rid) ? selected.filter((x) => x !== rid) : [...selected, rid]);
  };

  const chosen = selected.map((sid) => byId.get(sid) ?? { id: sid, name: t("{0} (unbekannt)", sid), color: "" });

  return (
    <>
      {name && selected.map((sid) => <input key={sid} type="hidden" name={name} value={sid} />)}
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ(""); }}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            className="flex min-h-9 w-full items-center gap-2 rounded-lg border border-input bg-transparent px-3 py-1.5 text-left text-sm outline-none transition-colors hover:border-white/25 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            aria-haspopup="listbox"
          >
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
              {chosen.length === 0 ? (
                <span className="text-muted-foreground">{multiple ? placeholder : none}</span>
              ) : multiple && chosen.length > 4 ? (
                <span>{chosen.length} {t("Rollen ausgewählt")}</span>
              ) : (
                chosen.map((r) => (
                  <span key={r.id} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-xs">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: dot(r.color) }} />
                    <span className="truncate">@{r.name}</span>
                    {multiple && (
                      <span
                        role="button"
                        tabIndex={-1}
                        aria-label={`${r.name} entfernen`}
                        className="-mr-0.5 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); set(selected.filter((x) => x !== r.id)); }}
                      >
                        <X className="size-3" />
                      </span>
                    )}
                  </span>
                ))
              )}
            </span>
            <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 gap-2 border border-white/10 bg-[#0c0c0e] p-2 shadow-2xl shadow-black/60">
          <div className="flex items-center gap-2 rounded-md border border-white/10 px-2">
            <Search className="size-3.5 text-muted-foreground" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("Rolle suchen …")}
              aria-label={t("Rolle suchen")}
              className="h-8 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div role="listbox" aria-multiselectable={multiple} className="nx-scroll max-h-64 overflow-y-auto overscroll-contain pr-1">
            {!multiple && (
              <button type="button" role="option" aria-selected={selected.length === 0} onClick={() => { set([]); setOpen(false); }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-white/[0.06]">
                <span className="grid size-4 place-items-center">{selected.length === 0 && <Check className="size-3.5" />}</span>
                {none}
              </button>
            )}
            {list.map((r) => {
              const on = selected.includes(r.id);
              return (
                <button key={r.id} type="button" role="option" aria-selected={on} onClick={() => toggle(r.id)}
                  className={cn("flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-white/[0.06]", on && "bg-white/[0.04]")}>
                  <span className={cn("grid size-4 shrink-0 place-items-center rounded border", on ? "mv-accent border-transparent" : "border-white/20")}>
                    {on && <Check className="size-3" />}
                  </span>
                  <span className="size-2 shrink-0 rounded-full" style={{ background: dot(r.color) }} />
                  <span className="truncate">{r.name}</span>
                </button>
              );
            })}
            {!list.length && <p className="px-2 py-3 text-center text-xs text-muted-foreground">{t("Keine Rolle gefunden.")}</p>}
          </div>
          {multiple && (
            <div className="flex items-center justify-between border-t border-white/[0.06] px-1 pt-2 text-xs text-muted-foreground">
              <span>{selected.length} {t("ausgewählt")}</span>
              <span className="flex gap-3">
                {selected.length > 0 && <button type="button" className="hover:text-foreground" onClick={() => set([])}>{t("Leeren")}</button>}
                <button type="button" className="hover:text-foreground" onClick={() => setOpen(false)}>{t("Fertig")}</button>
              </span>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}
