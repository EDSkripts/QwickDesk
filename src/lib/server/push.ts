import { createSign } from "node:crypto";
import { t } from "@/lib/i18n";
import { readFileSync } from "node:fs";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { db } from "./db";
import { decryptSecret, encryptSecret } from "./crypto";

/**
 * Push-Benachrichtigungen für alle Geräte:
 *  - Web-Push (VAPID): Browser, installierte PWA auf Windows/macOS/Android, iPhone/iPad ab iOS 16.4 (Home-Bildschirm)
 *  - FCM (Firebase Cloud Messaging): native Android-App – nur aktiv, wenn FIREBASE_SERVICE_ACCOUNT gesetzt ist
 * Die Desktop-App (Electron) erhält Benachrichtigungen über die Echtzeit-Verbindung und zeigt sie selbst an.
 *
 * VAPID-Schlüssel werden beim ersten Bedarf erzeugt und in `Setting` gespeichert (privater Schlüssel
 * AES-256-GCM-verschlüsselt). Payloads enthalten nur Titel, Kurztext und Link der Benachrichtigung.
 */

const VAPID_KEY = "push.vapid";
type Vapid = { publicKey: string; privateKey: string };
let vapidCache: Vapid | null = null;

export async function getVapid(): Promise<Vapid> {
  if (vapidCache) return vapidCache;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    vapidCache = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    return vapidCache;
  }
  const row = await db.setting.findUnique({ where: { key: VAPID_KEY } });
  const stored = row?.value as { publicKey?: string; privateKeyEnc?: string } | undefined;
  if (stored?.publicKey && stored.privateKeyEnc) {
    vapidCache = { publicKey: stored.publicKey, privateKey: decryptSecret(stored.privateKeyEnc) };
    return vapidCache;
  }
  const keys = generateVAPIDKeys();
  // create statt upsert: Bei gleichzeitigem Erzeugen gewinnt der erste, alle lesen danach denselben Schlüssel
  await db.setting
    .create({ data: { key: VAPID_KEY, value: { publicKey: keys.publicKey, privateKeyEnc: encryptSecret(keys.privateKey) } } })
    .catch(() => undefined);
  vapidCache = null;
  return getVapid();
}

function vapidSubject() {
  const url = process.env.APP_URL;
  return url?.startsWith("https://") ? url : "https://qwickdesk.de";
}

// ───────────────────────────── FCM (Android) ─────────────────────────────

type ServiceAccount = { project_id: string; client_email: string; private_key: string };
let saCache: ServiceAccount | null | undefined;

function serviceAccount(): ServiceAccount | null {
  if (saCache !== undefined) return saCache;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  try {
    // Inhalt der JSON-Datei, Base64 davon oder ein Dateipfad
    const json = !raw ? null : raw.startsWith("{") ? raw : /\.json$/i.test(raw) ? readFileSync(/* turbopackIgnore: true */ raw, "utf8") : Buffer.from(raw, "base64").toString("utf8");
    const sa = json ? (JSON.parse(json) as ServiceAccount) : null;
    saCache = sa?.project_id && sa.client_email && sa.private_key ? sa : null;
  } catch {
    saCache = null;
  }
  return saCache;
}

export function fcmEnabled() {
  return !!serviceAccount();
}

let fcmToken: { value: string; exp: number } | null = null;

async function fcmAccessToken(sa: ServiceAccount) {
  if (fcmToken && fcmToken.exp > Date.now() + 60_000) return fcmToken.value;
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key, "base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(t("FCM-Anmeldung fehlgeschlagen ({0})", res.status));
  const data = (await res.json()) as { access_token: string; expires_in: number };
  fcmToken = { value: data.access_token, exp: Date.now() + data.expires_in * 1000 };
  return fcmToken.value;
}

// ───────────────────────────── Versand ─────────────────────────────

export type PushPayload = { id: string; title: string; body?: string | null; link?: string | null };

/** Ergebnis je Abo: ok, gone (Abo ungültig → löschen) oder error (später erneut) */
type SendResult = "ok" | "gone" | "error";

async function sendWeb(sub: { endpoint: string; p256dh: string | null; auth: string | null }, p: PushPayload): Promise<SendResult> {
  if (!sub.p256dh || !sub.auth) return "gone";
  const vapid = await getVapid();
  try {
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify({ id: p.id, title: p.title, body: p.body ?? "", link: p.link ?? "/notifications" }),
      { TTL: 3600, urgency: "high", topic: p.id.slice(-32), vapidDetails: { subject: vapidSubject(), publicKey: vapid.publicKey, privateKey: vapid.privateKey }, timeout: 10_000 },
    );
    return "ok";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    return status === 404 || status === 410 ? "gone" : "error";
  }
}

async function sendFcm(token: string, p: PushPayload): Promise<SendResult> {
  const sa = serviceAccount();
  if (!sa) return "error";
  try {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${await fcmAccessToken(sa)}`, "content-type": "application/json" },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: p.title, body: p.body ?? "" },
          data: { link: p.link ?? "/notifications", id: p.id },
          android: { priority: "high", notification: { sound: "default", channel_id: "nexora", tag: p.id } },
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return "ok";
    return res.status === 404 || res.status === 400 ? "gone" : "error";
  } catch {
    return "error";
  }
}

/** Sendet eine Benachrichtigung an alle Geräte eines Benutzers; ungültige Abos werden entfernt. */
export async function pushToUser(userId: string, p: PushPayload) {
  const subs = await db.pushSubscription.findMany({ where: { userId } });
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      const r = s.kind === "FCM" ? await sendFcm(s.endpoint, p) : await sendWeb(s, p);
      if (r === "ok") {
        sent++;
        await db.pushSubscription.update({ where: { id: s.id }, data: { lastUsedAt: new Date(), failures: 0 } }).catch(() => undefined);
      } else if (r === "gone" || s.failures >= 20) {
        await db.pushSubscription.delete({ where: { id: s.id } }).catch(() => undefined);
      } else {
        await db.pushSubscription.update({ where: { id: s.id }, data: { failures: { increment: 1 } } }).catch(() => undefined);
      }
    }),
  );
  return { devices: subs.length, sent };
}
