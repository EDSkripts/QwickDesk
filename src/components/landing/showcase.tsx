import Image from "next/image";
import { t } from "@/lib/i18n";
import {
  AudioLines, Bell, Bot, ChartNoAxesColumn, Gavel, HandHeart, Headphones, MousePointerClick, Music, Radio, ScanFace, ScrollText,
  ShieldAlert, Sparkles, Ticket, UserPlus, Workflow, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./landing.module.css";

/** Logo-Kugel mit Umlaufbahnen und schwebenden Ereignissen aus Discord. */
export function HeroVisual() {
  const chips: { text: string; icon: LucideIcon; cls: string; d: string }[] = [
    { text: t("Ticket #128 erstellt"), icon: Ticket, cls: "left-[-4%] top-[14%]", d: "0s" },
    { text: t("Raid abgewehrt"), icon: ShieldAlert, cls: "right-[-6%] top-[30%]", d: "1.4s" },
    { text: t("Willkommen, Lena!"), icon: HandHeart, cls: "left-[2%] bottom-[18%]", d: "2.6s" },
    { text: t("Jetzt läuft: Radio"), icon: Music, cls: "right-[0%] bottom-[8%]", d: "3.8s" },
  ];
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[520px]" aria-hidden>
      <div className={cn("absolute inset-[12%] rounded-full bg-[radial-gradient(closest-side,rgb(63_144_255/0.35),transparent)] blur-2xl", styles.glow)} />
      <div className={cn("absolute inset-[4%] rounded-full border border-dashed border-[#3f90ff]/25", styles.spin)}>
        <span className="absolute left-1/2 top-0 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#3f90ff] shadow-[0_0_14px_#3f90ff]" />
      </div>
      <div className={cn("absolute inset-[16%] rounded-full border border-white/[0.07]", styles.spinReverse)}>
        <span className="absolute bottom-[6%] right-[12%] size-2 rounded-full bg-cyan-300 shadow-[0_0_12px_rgb(103_232_249)]" />
      </div>
      <div className={cn("absolute inset-[18%]", styles.float)}>
        <Image src="/brand/qwickdesk-kugel.webp" alt="" fill priority sizes="(max-width: 768px) 70vw, 380px" className="object-contain drop-shadow-[0_20px_60px_rgb(63_144_255/0.35)]" />
      </div>
      {chips.map(({ text, icon: Icon, cls, d }) => (
        <div key={text} className={cn("absolute hidden sm:block", cls)}>
          <div className={cn("flex items-center gap-2 rounded-full border border-white/10 bg-[#0b1220]/85 px-3.5 py-2 text-xs text-foreground/90 shadow-xl backdrop-blur", styles.chip)} style={{ "--d": d } as React.CSSProperties}>
            <Icon className="size-3.5 text-[#5b9cff]" />
            {text}
          </div>
        </div>
      ))}
    </div>
  );
}

export const MARQUEE: { label: string; icon: LucideIcon }[] = [
  { label: "Tickets", icon: Ticket },
  { label: "Captcha", icon: ScanFace },
  { get label() { return t("Anti-Raid"); }, icon: ShieldAlert },
  { label: "Moderation", icon: Gavel },
  { get label() { return t("Begrüßung"); }, icon: HandHeart },
  { get label() { return t("Reaktionsrollen"); }, icon: MousePointerClick },
  { get label() { return t("Statistik-Kanäle"); }, icon: ChartNoAxesColumn },
  { get label() { return t("Temporäre Kanäle"); }, icon: AudioLines },
  { get label() { return t("Musik-Bot"); }, icon: Music },
  { get label() { return t("Social Media"); }, icon: Radio },
  { get label() { return t("Server-Log"); }, icon: ScrollText },
  { get label() { return t("Automatisierungen"); }, icon: Workflow },
  { get label() { return t("Einladungen"); }, icon: UserPlus },
  { get label() { return t("Support-Warteraum"); }, icon: Headphones },
];

export function Marquee() {
  const items = [...MARQUEE, ...MARQUEE];
  return (
    <div className={cn("relative overflow-hidden py-2 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]", styles.marqueeWrap)}>
      <div className={styles.marquee}>
        {items.map(({ label, icon: Icon }, i) => (
          <span key={i} aria-hidden={i >= MARQUEE.length} className="mx-2 inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-sm text-foreground/75">
            <Icon className="size-4 text-[#5b9cff]" />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Nachbau eines Discord-Ticket-Panels. */
export function TicketMock() {
  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#2b2d31] p-4 text-left font-sans shadow-2xl">
      <div className="flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-full bg-[#0b1220]"><Bot className="size-4 text-[#5b9cff]" /></span>
        <span className="text-sm font-semibold text-white">QwickDesk</span>
        <span className="rounded bg-[#5865f2] px-1 text-[10px] font-semibold text-white">APP</span>
      </div>
      <div className="mt-2 rounded border-l-4 border-[#3f90ff] bg-[#232428] p-3">
        <p className="text-sm font-semibold text-white">{t("🎫 Support & Anliegen")}</p>
        <p className="mt-1 text-xs leading-relaxed text-[#dbdee1]">{t("Wähle unten eine Kategorie, um ein privates Ticket mit unserem Team zu eröffnen.")}</p>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {[t("❓ Fragen"), t("🛠️ Technischer Support"), t("🤝 Partnerschaften")].map((b) => (
          <span key={b} className="rounded bg-[#4e5058] px-2.5 py-1 text-xs text-white">{b}</span>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-[#b5bac1]">
        <span className={styles.typing}><span /><span /><span /></span>
        {t("Support-Team schreibt …")}
      </div>
    </div>
  );
}

/** Nachbau der Bot-Einstellungen im Dashboard – die Schalter gehen nacheinander an. */
export function DashboardMock() {
  const mods: { label: string; icon: LucideIcon; d: string }[] = [
    { label: t("Begrüßung"), icon: HandHeart, d: "0s" },
    { label: "Captcha", icon: ScanFace, d: "0.6s" },
    { label: t("Anti-Raid"), icon: ShieldAlert, d: "1.2s" },
    { label: t("Statistiken"), icon: ChartNoAxesColumn, d: "1.8s" },
    { label: t("Sprachkanäle"), icon: AudioLines, d: "2.4s" },
    { label: t("Social Media"), icon: Bell, d: "3s" },
  ];
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#070b14] shadow-[0_30px_120px_-20px_rgb(63_144_255/0.35)]">
      <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-3">
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="ml-3 rounded-md bg-white/[0.05] px-3 py-0.5 text-[11px] text-muted-foreground">qwickdesk.de/bot</span>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
        {mods.map(({ label, icon: Icon, d }) => (
          <div key={label} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03]"><Icon className="size-4 text-[#5b9cff]" /></span>
            <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
            <span className={styles.toggle} style={{ "--d": d } as React.CSSProperties} />
          </div>
        ))}
      </div>
    </div>
  );
}

export const COMING_SOON: { label: string; icon: LucideIcon }[] = [
  { label: "KI-Assistent", icon: Sparkles },
  { get label() { return t("Bewerbungen"); }, icon: UserPlus },
  { get label() { return t("Umfragen"); }, icon: ChartNoAxesColumn },
  { get label() { return t("Vorschläge"); }, icon: Bell },
  { get label() { return t("Bewertungen"); }, icon: HandHeart },
  { get label() { return t("Eigene Befehle"); }, icon: Workflow },
  { label: "Honeypot", icon: ShieldAlert },
];

export const lineClass = styles.line;
export const faqClasses = { item: styles.faq, icon: styles.faqIcon, body: styles.faqBody };
