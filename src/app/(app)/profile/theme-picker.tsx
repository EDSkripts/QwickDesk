"use client";

import { useEffect, useState } from "react";
import { t as tt } from "@/lib/i18n";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAction } from "@/components/common/use-action";
import { DEFAULT_THEME, THEME_PRESETS, themeVars, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { saveTheme } from "./actions";

const same = (a: Theme, b: Theme) => a.from === b.from && a.to === b.to && a.angle === b.angle;
const gradient = (t: Theme) => `linear-gradient(${t.angle}deg, ${t.from}, ${t.to})`;

/** Farbverlauf wählen: Vorlagen, zwei Farben, Winkel – mit Live-Vorschau im ganzen Dashboard */
export function ThemePicker({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);
  const { run, pending } = useAction();
  const dirty = !same(theme, initial);

  // Live-Vorschau: Variablen direkt am <html> setzen (überschreibt das gespeicherte Thema)
  useEffect(() => {
    const el = document.documentElement;
    const vars = themeVars(theme);
    for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
    return () => { for (const k of Object.keys(vars)) el.style.removeProperty(k); };
  }, [theme]);

  return (
    <div className="space-y-5">
      <div className="mv-accent mv-accent-glow relative flex h-28 items-end overflow-hidden rounded-2xl p-4">
        <span className="font-[family-name:var(--font-wordmark)] text-2xl font-semibold tracking-[-0.03em]">QwickDesk</span>
        <span className="ml-auto font-mono text-[11px] opacity-70">{theme.from} → {theme.to} · {theme.angle}°</span>
      </div>

      <div>
        <p className="mv-label mb-2.5">{tt("Vorlagen")}</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {THEME_PRESETS.map((p) => {
            const on = same(theme, p.theme);
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => setTheme(p.theme)}
                aria-pressed={on}
                className={cn("group rounded-2xl p-1.5 text-left transition-colors hover:bg-white/[0.05]", on && "bg-white/[0.07]")}
              >
                <span className="relative block h-10 rounded-xl ring-1 ring-inset ring-white/15" style={{ background: gradient(p.theme) }}>
                  {on && <Check className="absolute right-1.5 top-1.5 size-4" style={{ color: themeVars(p.theme)["--accent-fg"] }} />}
                </span>
                <span className="mt-1.5 block px-0.5 text-xs text-muted-foreground group-hover:text-foreground">{p.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <ColorField label={tt("Startfarbe")} value={theme.from} onChange={(from) => setTheme((t) => ({ ...t, from }))} />
        <ColorField label={tt("Endfarbe")} value={theme.to} onChange={(to) => setTheme((t) => ({ ...t, to }))} />
        <label className="block">
          <span className="mv-label mb-2 block">{tt("Richtung ·")} {theme.angle}°</span>
          <input
            type="range" min={0} max={360} step={5} value={theme.angle}
            onChange={(e) => setTheme((t) => ({ ...t, angle: Number(e.target.value) }))}
            className="h-10 w-full accent-[var(--accent-from)]"
            aria-label={tt("Richtung des Verlaufs in Grad")}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!dirty || pending} onClick={() => run(() => saveTheme({ theme }))}>{tt("Speichern")}</Button>
        {dirty && <Button variant="outline" disabled={pending} onClick={() => setTheme(initial)}>{tt("Verwerfen")}</Button>}
        <Button
          variant="ghost"
          className="ml-auto text-muted-foreground"
          disabled={pending || same(initial, DEFAULT_THEME)}
          onClick={() => { setTheme(DEFAULT_THEME); run(() => saveTheme({ theme: null })); }}
        >
          <RotateCcw /> {tt("Standard")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{tt("Gilt nur für dich. Die Vorschau zeigt sich sofort überall im Dashboard; gespeichert wird erst mit „Speichern“.")}</p>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) { setPrev(value); setText(value); }
  return (
    <label className="block">
      <span className="mv-label mb-2 block">{label}</span>
      <span className="mv-chip flex h-10 items-center gap-2 pl-1.5 pr-3">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value.toLowerCase())} className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label={label} />
        <input
          value={text}
          onChange={(e) => {
            const v = e.target.value.trim();
            setText(v);
            if (/^#[0-9a-fA-F]{6}$/.test(v)) onChange(v.toLowerCase());
          }}
          className="w-full bg-transparent font-mono text-sm outline-none"
          maxLength={7}
          aria-label={tt("{0} als Hex-Wert", label)}
        />
      </span>
    </label>
  );
}
