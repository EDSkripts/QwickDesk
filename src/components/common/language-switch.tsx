"use client";

import { LANG_COOKIE, LOCALES, getLocale, t, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Sprache merken (Cookie, 1 Jahr) und Seite in der neuen Sprache laden */
function switchLanguage(l: Locale) {
  document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  location.reload();
}

/** Umschalter EN | DE */
export function LanguageSwitch({ className }: { className?: string }) {
  const current = getLocale();
  const choose = (l: Locale) => { if (l !== current) switchLanguage(l); };
  return (
    <div role="group" aria-label={t("Sprache")} className={cn("inline-flex shrink-0 rounded-full border border-white/10 p-0.5 text-[11px] font-medium", className)}>
      {LOCALES.map((l) => (
        <button
          key={l.value} type="button" lang={l.value} title={l.label} aria-label={l.label} aria-pressed={l.value === current} onClick={() => choose(l.value)}
          className={cn("rounded-full px-2 py-1 transition-colors", l.value === current ? "bg-white/[0.12] text-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}
