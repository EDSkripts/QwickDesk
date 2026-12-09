/** Moderationsfall-Typen (gemeinsam Web + Bot). */
export const CASE_TYPES = {
  WARN: { label: "Verwarnung", icon: "⚠️", color: 0xf5a524 },
  TIMEOUT: { label: "Timeout", icon: "⏳", color: 0xf97316 },
  UNTIMEOUT: { label: "Timeout aufgehoben", icon: "✅", color: 0x2fc77a },
  KICK: { label: "Kick", icon: "👢", color: 0xf0525f },
  BAN: { label: "Bann", icon: "🔨", color: 0xb91c1c },
  UNBAN: { label: "Entbannung", icon: "🕊️", color: 0x2fc77a },
  NOTE: { label: "Notiz", icon: "📝", color: 0x64748b },
  AUTOMOD: { label: "Auto-Moderation", icon: "🤖", color: 0xa78bfa },
} as const;
export type CaseType = keyof typeof CASE_TYPES;

export function fmtDuration(ms: number) {
  const m = Math.round(ms / 60_000);
  if (m < 60) return `${m} Min.`;
  if (m < 1440) return `${Math.round(m / 60)} Std.`;
  return `${Math.round(m / 1440)} Tag(e)`;
}
