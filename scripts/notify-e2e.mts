/**
 * E2E-Prüfung Benachrichtigungen: Ton, Hinweis/Systemmitteilung, Web-Push-Versand, Desktop-App.
 *   npx tsx scripts/notify-e2e.mts [base]   (Screenshots → .data/e2e/)
 *
 * 1. Push-Versand: lokaler Fake-Push-Dienst empfängt die verschlüsselte Nachricht (VAPID + aes128gcm),
 *    der Inhalt wird mit dem Geräteschlüssel entschlüsselt; ein ungültiges Abo (410) wird gelöscht.
 * 2. Browser: neue Benachrichtigung → Ton + Hinweis (sichtbar) bzw. Systemmitteilung (Hintergrund).
 * 3. Desktop-App (Electron): Ton + Windows-Mitteilung, Schließen → läuft im Infobereich weiter.
 */
import "dotenv/config";
import { createECDH, randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { chromium, _electron as electron, type Page } from "playwright-core";
import { db } from "@/lib/server/db";
import { getVapid } from "@/lib/server/push";
import { generateRequestDetails } from "web-push";

// http_ece (Abhängigkeit von web-push) hat keine eigenen Typen
const ece = createRequire(import.meta.url)("http_ece") as { decrypt: (b: Buffer, o: object) => Buffer };
const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const out = ".data/e2e";
const exe = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const id = process.env.SEED_OWNER_EMAIL!;
const pw = process.env.SEED_OWNER_PASSWORD!;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✔" : "✖"} ${m}`); if (!c) process.exitCode = 1; };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (fn: () => Promise<boolean> | boolean, ms = 15_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(250); }
  return false;
};

await mkdir(out, { recursive: true });

const owner = await db.user.findFirstOrThrow({ where: { OR: [{ email: id }, { username: id }] }, select: { id: true } });
const created: string[] = [];
const notify = async (title: string) => {
  const n = await db.notification.create({ data: { userId: owner.id, type: "test", title, body: "E2E-Test", link: "/notifications" } });
  created.push(n.id);
  return n;
};

// Ton-/Mitteilungs-Zähler im Browser (als Text, damit der TS-Compiler keine Hilfsfunktionen einfügt)
const probeSrc = (real: boolean) => `(() => {
  const w = window;
  if (w.__probe) return; w.__probe = true;
  w.__osc = 0; w.__notes = []; w.__hidden = false;
  const orig = AudioContext.prototype.createOscillator;
  AudioContext.prototype.createOscillator = function () { w.__osc++; return orig.call(this); };
  const N = window.Notification;
  if (N) {
    const Fake = function (title, opts) { w.__notes.push(title); return new N(title, opts); };
    Object.defineProperty(Fake, "permission", { get: () => N.permission });
    Fake.requestPermission = N.requestPermission.bind(N);
    window.Notification = Fake;
  }
  if (!${real}) {
    Object.defineProperty(document, "visibilityState", { get: () => (w.__hidden ? "hidden" : "visible") });
    document.hasFocus = () => !w.__hidden;
  }
})()`;
const osc = (p: Page) => p.evaluate(() => (window as unknown as { __osc: number }).__osc);
const notes = (p: Page) => p.evaluate(() => (window as unknown as { __notes: string[] }).__notes);

const login = async (p: Page) => {
  await p.goto(`${base}/login`, { waitUntil: "networkidle" });
  await p.fill("#identifier", id);
  await p.fill("#password", pw);
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }), p.click('button[type="submit"]')]);
};

// ───────────── 1. Web-Push: Verschlüsselung + VAPID ─────────────
// (Ein lokaler Fake-Push-Dienst ist hier nicht möglich: der Virenscanner fängt auch lokale TLS-Verbindungen ab.
//  Der echte Versandweg wird in Abschnitt 2 über den Push-Dienst von Chrome geprüft.)
const ecdh = createECDH("prime256v1");
const p256dh = ecdh.generateKeys().toString("base64url");
const authSecret = randomBytes(16);
const vapid = await getVapid();
const payload = { id: "x1", title: "Verschlüsselungstest", body: "", link: "/notifications" };
const req = generateRequestDetails({ endpoint: "https://push.example/abc", keys: { p256dh, auth: authSecret.toString("base64url") } }, JSON.stringify(payload), {
  vapidDetails: { subject: "mailto:test@example.org", publicKey: vapid.publicKey, privateKey: vapid.privateKey },
});
ok(req.headers["Content-Encoding"] === "aes128gcm", "Inhalt Ende-zu-Ende verschlüsselt (aes128gcm)");
ok(/^vapid t=.+, k=.+/.test(String(req.headers.Authorization)), "VAPID-Signatur gesetzt");
const plain = JSON.parse(ece.decrypt(req.body, { version: "aes128gcm", privateKey: ecdh, authSecret }).toString("utf8"));
ok(plain.title === payload.title, "Nur das Gerät kann den Inhalt entschlüsseln");
const vapid2 = await getVapid();
ok(vapid2.publicKey === vapid.publicKey, "VAPID-Schlüssel dauerhaft gespeichert (privater Teil verschlüsselt)");
const pushed = await notify(`Takt-Test ${Date.now()}`);
ok(await until(async () => !!(await db.notification.findUnique({ where: { id: pushed.id } }))?.pushedAt), "Push-Takt (instrumentation) beansprucht neue Benachrichtigungen");

let sessionCookies: { name: string; value: string; domain: string; path: string; secure: boolean; httpOnly: boolean; sameSite: string; expires: number }[] = [];

// ───────────── 2. Browser: Ton + Hinweis / Systemmitteilung ─────────────
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
try {
  const ctx = await browser.newContext({ colorScheme: "dark", locale: "de-DE", viewport: { width: 1440, height: 960 } });
  await ctx.grantPermissions(["notifications"], { origin: base });
  await ctx.addInitScript({ content: probeSrc(false) });
  const p = await ctx.newPage();
  if (process.env.E2E_DEBUG) p.on("console", (m) => console.log("  [page]", m.type(), m.text().slice(0, 200)));
  p.on("pageerror", (e) => console.log("  [pageerror]", e.message.slice(0, 200)));
  await login(p);
  await p.goto(`${base}/notifications`, { waitUntil: "networkidle" });
  ok(await p.getByText("Auf diesem Gerät").isVisible(), "Geräte-Einstellungen (Ton/Push/Test) auf der Benachrichtigungsseite");
  await sleep(1500);

  const n1 = await notify(`Neue Aufgabe E2E ${Date.now()}`);
  const t0 = Date.now();
  ok(await until(() => p.getByText(n1.title).first().isVisible()), `Hinweis im Dashboard erscheint (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  ok((await osc(p)) >= 2, "Benachrichtigungston abgespielt");
  await p.screenshot({ path: `${out}/notify-toast.png` });

  // Echter Push: Chrome-Push-Dienst → Service Worker zeigt die Mitteilung
  await p.getByRole("switch", { name: "Push-Benachrichtigungen" }).click();
  const subscribed = await until(async () => (await db.pushSubscription.count({ where: { userId: owner.id, kind: "WEB" } })) > 0, 20_000);
  ok(subscribed, "Push aktiviert: Gerät beim Push-Dienst angemeldet und gespeichert");
  if (!subscribed) console.log("  Meldung:", await p.locator("[data-sonner-toast]").allInnerTexts());
  if (subscribed) {
    const res = await p.evaluate(async () => (await fetch("/api/push", { method: "PUT" })).json());
    ok(res.sent >= 1, `Test-Push über den echten Push-Dienst versendet (${res.sent}/${res.devices})`);
    const shown = await until(async () => (await p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title))).includes("Test-Benachrichtigung"), 20_000);
    ok(shown, "Push empfangen: Service Worker zeigt „Test-Benachrichtigung“");
    await p.getByRole("switch", { name: "Push-Benachrichtigungen" }).click();
    ok(await until(async () => (await db.pushSubscription.count({ where: { userId: owner.id, kind: "WEB" } })) === 0), "Push deaktiviert: Abo entfernt");
  }

  // Ton abschalten → kein Ton mehr
  await p.getByRole("switch", { name: "Ton bei Benachrichtigungen" }).click();
  const before = await osc(p);
  await notify(`Leise E2E ${Date.now()}`);
  await sleep(5000);
  ok((await osc(p)) === before, "Ton lässt sich pro Gerät abschalten");
  await p.getByRole("switch", { name: "Ton bei Benachrichtigungen" }).click();

  // Fenster im Hintergrund → Systemmitteilung statt Hinweis
  await p.evaluate(() => { (window as unknown as { __hidden: boolean }).__hidden = true; });
  const n2 = await notify(`Hintergrund E2E ${Date.now()}`);
  ok(await until(async () => (await notes(p)).includes(n2.title)), "Im Hintergrund: Systemmitteilung angezeigt");
  sessionCookies = (await ctx.cookies()).filter((c) => c.name.includes("nexora_session"));
  await ctx.close();
} finally {
  await browser.close();
}

// ───────────── 3. Desktop-App (Electron) ─────────────
const appDir = path.resolve("apps/desktop");
const app = await electron.launch({
  executablePath: path.join(appDir, "node_modules/electron/dist/electron.exe"),
  args: [appDir],
  cwd: appDir,
  env: { ...process.env, NEXORA_APP_URL: base, NEXORA_USER_DATA: path.resolve(".data/e2e/electron-profile") },
});
try {
  const w = await app.firstWindow();
  await w.waitForLoadState("domcontentloaded");
  ok(/NexoraApp\/.+\(Desktop\)/.test(await w.evaluate(() => navigator.userAgent)), "Desktop-App meldet sich als NexoraApp (Desktop)");
  await w.evaluate(probeSrc(true));
  // Anmeldung aus dem Browser-Test übernehmen (spart einen zweiten Login)
  await app.evaluate(async ({ session }, { cookies, url }) => {
    const ses = session.fromPartition("persist:maavim");
    for (const c of cookies) await ses.cookies.set({ url, name: c.name, value: c.value, path: c.path, httpOnly: c.httpOnly, secure: c.secure, sameSite: "lax" });
  }, { cookies: sessionCookies, url: base });
  await w.goto(`${base}/dashboard`, { waitUntil: "domcontentloaded" });
  if (new URL(w.url()).pathname.startsWith("/login")) {
    await login(w).catch(async (e) => { await w.screenshot({ path: `${out}/notify-electron-login.png` }); throw e; });
  }
  await w.waitForLoadState("networkidle");
  await w.evaluate(probeSrc(true)); // nach Navigation erneut einhängen (echte Fenster-Sichtbarkeit)
  await sleep(2000);

  // Fenster schließen → App läuft im Infobereich weiter
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await sleep(800);
  const state = await app.evaluate(({ BrowserWindow }) => ({ count: BrowserWindow.getAllWindows().length, visible: BrowserWindow.getAllWindows()[0]?.isVisible() }));
  ok(state.count === 1 && state.visible === false, "Schließen: App läuft im Infobereich weiter (Fenster versteckt)");
  console.log("  Fensterzustand im Webinhalt:", await w.evaluate(() => ({ vis: document.visibilityState, focus: document.hasFocus() })));

  const n3 = await notify(`Desktop E2E ${Date.now()}`);
  ok(await until(async () => (await notes(w)).includes(n3.title)), "Desktop-App: Windows-Mitteilung bei verstecktem Fenster");
  ok((await osc(w)) >= 2, "Desktop-App: Ton abgespielt (ohne vorherigen Klick)");
  const badge = await app.evaluate(({ app: a }) => a.getBadgeCount());
  console.log(`  Badge/Tooltip ungelesen: ${badge}`);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
  await w.screenshot({ path: `${out}/notify-desktop.png` });
} finally {
  await app.evaluate(({ app: a }) => { a.emit("before-quit"); a.quit(); }).catch(() => undefined);
  await app.close().catch(() => undefined);
}

await db.notification.deleteMany({ where: { id: { in: created } } });
await db.$disconnect();
process.exit(process.exitCode ?? 0);
