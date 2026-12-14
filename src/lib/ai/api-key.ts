import { db } from "@/lib/server/db";
import { decryptSecret } from "@/lib/server/crypto";

export const AI_KEY_SETTING = "ai.apiKey";

/** Claude-API-Schlüssel: verschlüsselt in Setting („ai.apiKey“) oder ANTHROPIC_API_KEY. */
export async function getAiApiKey(): Promise<string | null> {
  const row = await db.setting.findUnique({ where: { key: AI_KEY_SETTING } });
  const enc = (row?.value as { enc?: string } | null)?.enc;
  if (enc) {
    try { return decryptSecret(enc); } catch { /* Schlüssel nicht entschlüsselbar → Umgebungsvariable versuchen */ }
  }
  return process.env.ANTHROPIC_API_KEY?.trim() || null;
}
