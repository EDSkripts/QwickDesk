"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { Smile } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { EMOJI_GROUPS, searchEmojis } from "@/lib/emojis";
import { cn } from "@/lib/utils";

const RECENT_KEY = "nexora.recentEmojis";
const readRecent = (): string[] => {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]").filter((x: unknown) => typeof x === "string").slice(0, 24); } catch { return []; }
};

/** Emoji-Knopf mit Auswahl: Suche (deutsch), zuletzt benutzt, Kategorien. */
export function EmojiPicker({ onPick, className, compact = false }: { onPick: (emoji: string) => void; className?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState(EMOJI_GROUPS[0].key);
  const [recent, setRecent] = useState<string[]>([]);

  const pick = (e: string) => {
    onPick(e);
    const next = [e, ...readRecent().filter((x) => x !== e)].slice(0, 24);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* privater Modus */ }
    setRecent(next);
  };
  const results = q.trim() ? searchEmojis(q).map((x) => x.e) : null;
  const group = EMOJI_GROUPS.find((x) => x.key === tab) ?? EMOJI_GROUPS[0];
  const grid = (list: string[]) => (
    <div className="grid grid-cols-8 gap-0.5">
      {list.map((e) => (
        <button key={e} type="button" onClick={() => pick(e)} title={e} aria-label={t("Emoji {0} einfügen", e)}
          className="grid size-8 place-items-center rounded-md text-lg leading-none hover:bg-white/10 focus-visible:bg-white/10 focus-visible:outline-none">
          {e}
        </button>
      ))}
    </div>
  );

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) { setRecent(readRecent()); setQ(""); } }}>
      {compact ? (
        <PopoverTrigger aria-label={t("Emoji einfügen")} title={t("Emoji einfügen")} className={cn("grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-white/[0.06] hover:text-foreground focus-visible:bg-white/[0.06]", className)}>
          <Smile className="size-5" />
        </PopoverTrigger>
      ) : (
        <PopoverTrigger className={cn("inline-flex items-center gap-1.5 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground", className)}>
          <Smile className="size-3.5" /> Emoji
        </PopoverTrigger>
      )}
      <PopoverContent align="start" className="w-[19rem] p-2">
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Suchen, z. B. danke, haken, party …")} aria-label={t("Emoji suchen")} className="mb-2 h-8" />
        {results ? (
          results.length ? grid(results) : <p className="px-1 py-4 text-center text-xs text-muted-foreground">{t("Nichts gefunden.")}</p>
        ) : (
          <>
            {recent.length > 0 && (
              <div className="mb-2">
                <p className="mb-1 px-1 text-[11px] text-muted-foreground">{t("Zuletzt benutzt")}</p>
                {grid(recent.slice(0, 8))}
              </div>
            )}
            <div className="mb-1.5 flex gap-0.5 border-b pb-1.5" role="tablist" aria-label={t("Emoji-Kategorien")}>
              {EMOJI_GROUPS.map((x) => (
                <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} title={x.label} aria-label={x.label} onClick={() => setTab(x.key)}
                  className={cn("grid size-8 place-items-center rounded-md text-base", tab === x.key ? "bg-white/10" : "opacity-60 hover:opacity-100")}>
                  {x.icon}
                </button>
              ))}
            </div>
            <p className="mb-1 px-1 text-[11px] text-muted-foreground">{group.label}</p>
            <div className="max-h-56 overflow-y-auto pr-1">{grid(group.items.map((x) => x.e))}</div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
