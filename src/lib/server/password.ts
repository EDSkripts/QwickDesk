import { hash, verify } from "@node-rs/argon2";
import { t } from "@/lib/i18n";

// Argon2id mit OWASP-Empfehlung (m=19 MiB, t=2, p=1)
const OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 } as const;

export function hashPassword(password: string) {
  return hash(password, OPTS);
}

export async function verifyPassword(hashValue: string, password: string) {
  try {
    return await verify(hashValue, password);
  } catch {
    return false;
  }
}

/** Dummy-Hash, damit Login-Antwortzeiten bei unbekannten Konten gleich bleiben (Timing-Schutz). */
let dummy: string | null = null;
export async function burnPasswordCheck(password: string) {
  dummy ??= await hashPassword("nexora-timing-dummy");
  await verifyPassword(dummy, password);
}

export function passwordPolicyError(pw: string): string | null {
  if (pw.length < 10) return t("Das Passwort muss mindestens 10 Zeichen lang sein.");
  if (pw.length > 200) return t("Das Passwort ist zu lang.");
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return t("Das Passwort muss Buchstaben und Zahlen enthalten.");
  return null;
}
