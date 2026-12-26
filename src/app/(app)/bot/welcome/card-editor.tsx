"use client";

import { useEffect, useState } from "react";
import { t as tt } from "@/lib/i18n";
import { Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FormRow, NativeSelect } from "@/components/common/form";
import type { ModuleConfig } from "@/lib/bot/modules";
import { CARD_FONTS } from "@/lib/bot/card-fonts";
import { ColorField, ImagePicker, TemplateField, ToggleRow, type Asset } from "../ui";
import { previewWelcomeCard } from "./actions";

type Card = ModuleConfig<"welcome">["card"];
const VARS = ["username", "server", "memberCount"];

export function CardSettings({ card, onChange, assets }: { card: Card; onChange: (c: Card) => void; assets: Asset[] }) {
  const set = (patch: Partial<Card>) => onChange({ ...card, ...patch });
  return (
    <div className="space-y-4">
      <ToggleRow label={tt("Willkommenskarte als Bild senden")} hint={tt("Ersetzt das Bild unter der Nachricht und das kleine Profilbild.")} checked={card.enabled} onChange={(v) => set({ enabled: v })} />
      {card.enabled && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <TemplateField label={tt("Titel auf der Karte")} value={card.title} onChange={(v) => set({ title: v })} vars={VARS} rows={1} max={120} />
            <TemplateField label={tt("Untertitel")} value={card.subtitle} onChange={(v) => set({ subtitle: v })} vars={VARS} rows={1} max={120} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <FormRow label={tt("Schriftart")}>
              <NativeSelect value={card.font} onChange={(e) => set({ font: e.target.value as Card["font"] })}>
                {Object.entries(CARD_FONTS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
              </NativeSelect>
            </FormRow>
            <ColorField label={tt("Textfarbe")} value={card.textColor} onChange={(v) => set({ textColor: v })} />
            <ColorField label={tt("Akzentfarbe (Rahmen, Streifen)")} value={card.accentColor} onChange={(v) => set({ accentColor: v })} />
            <ColorField label={tt("Hintergrundfarbe")} value={card.backgroundColor} onChange={(v) => set({ backgroundColor: v })} />
            <ColorField label={tt("Farbe der Überlagerung")} value={card.overlayColor} onChange={(v) => set({ overlayColor: v })} />
            <FormRow label={tt("Deckkraft der Überlagerung: {0} %", card.overlayOpacity)}>
              <Input type="range" min={0} max={100} step={5} value={card.overlayOpacity} onChange={(e) => set({ overlayOpacity: Number(e.target.value) })} className="h-9 px-0 accent-white" />
            </FormRow>
          </div>
          <FormRow label={tt("Verzierung")}>
            <NativeSelect value={card.stripes ? card.decor : "none"} onChange={(e) => set(e.target.value === "none" ? { stripes: false } : { stripes: true, decor: e.target.value as typeof card.decor })}>
              <option value="streak">{tt("Lichtstreifen (Lichtstreifen-Stil)")}</option>
              <option value="stripes">{tt("Streifen links und rechts")}</option>
              <option value="none">{tt("keine")}</option>
            </NativeSelect>
          </FormRow>
          <ImagePicker label={tt("Hintergrundbild (optional, wird auf 1024 × 450 zugeschnitten)")} value={card.backgroundAssetId} onChange={(v) => set({ backgroundAssetId: v })} assets={assets} />
        </>
      )}
    </div>
  );
}

/** Echte Vorschau: das Bild wird mit derselben Funktion gerendert, die auch der Bot benutzt. */
export function CardPreview({ card, serverName, memberCount }: { card: Card; serverName: string; memberCount: number }) {
  const [src, setSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(card);
  useEffect(() => {
    if (!card.enabled) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setBusy(true);
      const r = await previewWelcomeCard({ card: JSON.parse(key), serverName, memberCount });
      if (cancelled) return;
      setBusy(false);
      if (r.ok) { setSrc(r.data as string); setError(null); } else setError(r.error);
    }, 500);
    return () => { cancelled = true; clearTimeout(t); };
  }, [key, card.enabled, serverName, memberCount]);
  if (!card.enabled) return null;
  return (
    <div className="relative overflow-hidden rounded-lg border bg-black/20">
      {/* eslint-disable-next-line @next/next/no-img-element -- data-URL aus der Server Action */}
      {src ? <img src={src} alt={tt("Vorschau der Willkommenskarte")} className="w-full" /> : <div className="aspect-[1024/450]" />}
      {busy && <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-black/60"><Loader2 className="size-4 animate-spin" /></span>}
      {error && <p className="p-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}
