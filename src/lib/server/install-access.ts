import "server-only";
import { db } from "./db";
import { verifyInstallToken } from "./install-token";

/** Prüft einen Installations-Link: Signatur, Ablauf und ob das Konto noch aktiv ist. */
export async function installTokenUser(token: string | null | undefined) {
  const userId = verifyInstallToken(token);
  if (!userId) return null;
  const u = await db.user.findUnique({ where: { id: userId }, select: { id: true, status: true, loginEnabled: true } });
  return u && u.status === "ACTIVE" && u.loginEnabled ? u.id : null;
}
