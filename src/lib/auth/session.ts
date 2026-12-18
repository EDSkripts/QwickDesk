import "server-only";
import { cookies, headers } from "next/headers";
import { mainDb as db } from "@/lib/server/db";
import { randomToken, sha256 } from "@/lib/server/crypto";
import { getSetting } from "@/lib/server/settings";

export const SESSION_COOKIE = process.env.APP_URL?.startsWith("https://") ? "__Host-nexora_session" : "nexora_session";
const secureCookies = process.env.APP_URL?.startsWith("https://") ?? false;

export async function requestMeta() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  return { ip, userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
}

/** Legt eine neue Session an und setzt das HttpOnly-Cookie. */
export async function createSession(userId: string, remember: boolean) {
  const sec = await getSetting("security");
  const token = randomToken(32);
  const ttlMs = remember ? sec.rememberDays * 86_400_000 : sec.sessionHours * 3_600_000;
  const expiresAt = new Date(Date.now() + ttlMs);
  const meta = await requestMeta();

  await db.session.create({
    data: { id: sha256(token), userId, remember, expiresAt, ip: meta.ip, userAgent: meta.userAgent },
  });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: secureCookies,
    sameSite: "lax",
    path: "/",
    // Ohne „Angemeldet bleiben“: Browser-Session-Cookie (endet mit dem Browser) + serverseitiges Ablaufdatum
    ...(remember ? { expires: expiresAt } : {}),
  });
}

export async function readSessionToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function destroyCurrentSession() {
  const token = await readSessionToken();
  if (token) {
    await db.session.updateMany({ where: { id: sha256(token), revokedAt: null }, data: { revokedAt: new Date() } });
  }
  (await cookies()).delete(SESSION_COOKIE);
}

export async function revokeAllSessions(userId: string, exceptCurrent = false) {
  const token = exceptCurrent ? await readSessionToken() : null;
  await db.session.updateMany({
    where: { userId, revokedAt: null, ...(token ? { NOT: { id: sha256(token) } } : {}) },
    data: { revokedAt: new Date() },
  });
}
