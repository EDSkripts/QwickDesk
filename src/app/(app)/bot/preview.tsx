"use client";

import { Fragment } from "react";
import { t } from "@/lib/i18n";

/**
 * Minimaler Discord-Markdown-Renderer für Vorschauen:
 * # / ## / ### Überschriften, -# Kleintext, > Zitat, **fett**, *kursiv*, __unterstrichen__, `code`, <@…>/<#…>-Erwähnungen.
 * Rendert ausschließlich Text-Knoten (kein dangerouslySetInnerHTML).
 */
export function DiscordMarkdown({ text, className }: { text: string; className?: string }) {
  const lines = text.split("\n");
  return (
    <div className={className}>
      {lines.map((line, i) => {
        if (/^###\s/.test(line)) return <div key={i} className="mt-1 text-base font-bold text-white">{inline(line.slice(4))}</div>;
        if (/^##\s/.test(line)) return <div key={i} className="mt-1 text-lg font-bold text-white">{inline(line.slice(3))}</div>;
        if (/^#\s/.test(line)) return <div key={i} className="mt-1 text-[22px] font-bold text-white">{inline(line.slice(2))}</div>;
        if (/^-#\s/.test(line)) return <div key={i} className="text-xs text-[#949ba4]">{inline(line.slice(3))}</div>;
        if (/^>\s?/.test(line)) return <div key={i} className="border-l-4 border-[#4e5058] pl-3">{inline(line.replace(/^>\s?/, ""))}</div>;
        return <div key={i} className="min-h-[1.375em] whitespace-pre-wrap">{inline(line)}</div>;
      })}
    </div>
  );
}

function inline(s: string): React.ReactNode {
  const re = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|`[^`]+`|<@&?\d+>|<#\d+>)/g;
  const parts = s.split(re);
  return parts.map((p, i) => {
    if (!p) return null;
    if (p.startsWith("**") && p.endsWith("**")) return <b key={i} className="text-white">{p.slice(2, -2)}</b>;
    if (p.startsWith("__") && p.endsWith("__")) return <u key={i}>{p.slice(2, -2)}</u>;
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) return <i key={i}>{p.slice(1, -1)}</i>;
    if (p.startsWith("`") && p.endsWith("`")) return <code key={i} className="rounded bg-[#1e1f22] px-1 text-[13px]">{p.slice(1, -1)}</code>;
    if (/^<@&?\d+>$/.test(p)) return <span key={i} className="rounded bg-[#5865f2]/30 px-0.5 text-[#c9cdfb]">@{p.includes("&") ? t("Rolle") : t("Nutzer")}</span>;
    if (/^<#\d+>$/.test(p)) return <span key={i} className="rounded bg-[#5865f2]/30 px-0.5 text-[#c9cdfb]">{t("#kanal")}</span>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}

/** Discord-Nachrichtenrahmen mit Bot-Avatar für Vorschauen. */
export function DiscordMessage({ children, name = "QwickDesk" }: { children: React.ReactNode; name?: string }) {
  return (
    <div className="rounded-lg bg-[#313338] p-3 text-[15px] leading-[1.375] text-[#dbdee1]">
      <div className="flex gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- statisches Logo */}
        <img src="/brand/qwickdesk-logo.png" alt="" className="size-10 shrink-0 rounded-full bg-[#1e1f22] object-contain p-1" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5"><span className="font-medium text-white">{name}</span><span className="rounded bg-[#5865f2] px-1 text-[10px] font-semibold text-white">APP</span></div>
          <div className="mt-1 space-y-2">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** Klassisches Discord-Embed für Vorschauen. */
export function DiscordEmbed({ color, title, description, fields, footer, image, thumbnail, author }: {
  color: string; title?: string; description?: string; fields?: { name: string; value: string; inline?: boolean }[]; footer?: string; image?: string | null; thumbnail?: string | null; author?: string;
}) {
  return (
    <div className="flex max-w-[520px] overflow-hidden rounded bg-[#2b2d31]">
      <div className="w-1 shrink-0" style={{ background: color }} />
      <div className="min-w-0 flex-1 p-3">
        <div className="flex gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            {author && <div className="text-xs font-semibold text-white">{author}</div>}
            {title && <div className="font-semibold text-white">{title}</div>}
            {description && <DiscordMarkdown text={description} className="text-sm" />}
            {!!fields?.length && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                {fields.map((f, i) => (
                  <div key={i} className={f.inline ? "" : "col-span-3"}>
                    <div className="text-xs font-semibold text-white">{f.name}</div>
                    <DiscordMarkdown text={f.value} className="text-sm" />
                  </div>
                ))}
              </div>
            )}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- Vorschau */}
          {thumbnail && <img src={thumbnail} alt="" className="size-20 shrink-0 rounded object-cover" />}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- Vorschau */}
        {image && <img src={image} alt="" className="mt-3 max-h-64 w-full rounded object-cover" />}
        {footer && <div className="mt-2 text-xs text-[#949ba4]">{footer}</div>}
      </div>
    </div>
  );
}
