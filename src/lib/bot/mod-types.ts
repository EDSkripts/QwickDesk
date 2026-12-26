/** Moderationsfall-Typen (gemeinsam Web + Bot). */
import { t } from "@/lib/i18n";
export const CASE_TYPES = {
  WARN: { get label() { return t("Verwarnung"); }, icon: "⚠️", color: 0xf5a524 },
  TIMEOUT: { label: "Timeout", icon: "⏳", color: 0xf97316 },
  UNTIMEOUT: { get label() { return t("Timeout aufgehoben"); }, icon: "✅", color: 0x2fc77a },
  KICK: { label: "Kick", icon: "👢", color: 0xf0525f },
  BAN: { get label() { return t("Bann"); }, icon: "🔨", color: 0xb91c1c },
  UNBAN: { get label() { return t("Entbannung"); }, icon: "🕊️", color: 0x2fc77a },
  NOTE: { get label() { return t("Notiz"); }, icon: "📝", color: 0x64748b },
  AUTOMOD: { get label() { return t("Auto-Moderation"); }, icon: "🤖", color: 0xa78bfa },
} as const;
export type CaseType = keyof typeof CASE_TYPES;

export function fmtDuration(ms: number) {
  const m = Math.round(ms / 60_000);
  if (m < 60) return t("{0} Min.", m);
  if (m < 1440) return t("{0} Std.", Math.round(m / 60));
  return t("{0} Tag(e)", Math.round(m / 1440));
}
