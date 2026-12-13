/**
 * E2E-Prüfung „Apps & Downloads“ + Echtzeit-Sync gegen den lokalen Dev-Server.
 *   npx tsx scripts/apps-e2e.mts [base]   (Screenshots → .data/e2e/)
 * Zwei getrennte Browser-Sitzungen (A = „Handy“, B = „Desktop“): B lädt eine Test-APK hoch,
 * A muss die neue Version ohne manuelles Neuladen sehen (SSE → router.refresh).
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const out = ".data/e2e";
const exe = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const id = process.env.SEED_OWNER_EMAIL!;
const pw = process.env.SEED_OWNER_PASSWORD!;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✔" : "✖"} ${m}`); if (!c) process.exitCode = 1; };

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, headless: true });
try {
  const login = async (ctxOpts: Parameters<typeof browser.newContext>[0]) => {
    const ctx = await browser.newContext({ colorScheme: "dark", locale: "de-DE", ...ctxOpts });
    const p = await ctx.newPage();
    await p.goto(`${base}/login`, { waitUntil: "networkidle" });
    await p.fill("#identifier", id);
    await p.fill("#password", pw);
    await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }), p.click('button[type="submit"]')]);
    return { ctx, p };
  };

  // Öffentliche PWA-Dateien
  const man = await fetch(`${base}/manifest.webmanifest`);
  ok(man.ok && (await man.json()).start_url === "/dashboard", "Manifest erreichbar, start_url=/dashboard");
  ok((await fetch(`${base}/sw.js`)).ok, "Service Worker erreichbar");
  ok((await fetch(`${base}/offline.html`)).ok, "Offline-Seite erreichbar");
  ok((await fetch(`${base}/api/live?once=1`)).status === 401, "/api/live ohne Anmeldung gesperrt");
  ok((await fetch(`${base}/api/app-downloads/android`)).status === 401, "Download ohne Anmeldung gesperrt");

  const A = await login({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36 NexoraApp/1.0 (Mobile)" });
  const B = await login({ viewport: { width: 1440, height: 960 } });

  // SSE liefert eine Version
  const v = await A.p.evaluate(() => new Promise<string>((res, rej) => {
    const es = new EventSource("/api/live");
    es.addEventListener("version", (e) => { es.close(); res((e as MessageEvent).data); });
    setTimeout(() => rej(new Error("timeout")), 10_000);
  })).catch(() => "");
  ok(!!v, `SSE /api/live liefert Version (${v.slice(0, 24)}…)`);

  await A.p.goto(`${base}/downloads`, { waitUntil: "networkidle" });
  await B.p.goto(`${base}/downloads`, { waitUntil: "networkidle" });
  ok(await A.p.getByText("Für dieses Gerät").first().isVisible(), "Gerät (Android) erkannt und markiert");
  await A.p.screenshot({ path: `${out}/apps-downloads-mobile.png` });

  // B lädt Test-APK hoch (ZIP-Signatur), 9 MB → 2 Upload-Teile
  const apk = Buffer.alloc(9 * 1024 * 1024, 7);
  apk.write("PK\u0003\u0004", 0, "latin1");
  const sha = createHash("sha256").update(apk).digest("hex");
  const card = B.p.locator("section", { hasText: "Android-App" }).first();
  await card.getByPlaceholder("Version, z. B. 1.0.0").fill("0.0.1-test");
  await card.locator('input[type="file"]').setInputFiles({ name: "test.apk", mimeType: "application/vnd.android.package-archive", buffer: apk });
  await B.p.getByText("Android-App 0.0.1-test bereitgestellt").waitFor({ timeout: 30_000 });
  ok(true, "Chunk-Upload (2 Teile) abgeschlossen");

  // A sieht die neue Version ohne Neuladen (Echtzeit)
  const t0 = Date.now();
  const seen = await A.p.getByText("Version 0.0.1-test").first().waitFor({ timeout: 20_000 }).then(() => true).catch(() => false);
  ok(seen, `Echtzeit: zweites Gerät zeigt neue Version nach ${((Date.now() - t0) / 1000).toFixed(1)} s ohne Neuladen`);
  await B.p.screenshot({ path: `${out}/apps-downloads-desktop.png` });

  // Download + Prüfsumme
  const dl = await B.p.evaluate(async () => {
    const r = await fetch("/api/app-downloads/android");
    const b = new Uint8Array(await r.arrayBuffer());
    const h = await crypto.subtle.digest("SHA-256", b);
    return { status: r.status, cd: r.headers.get("content-disposition"), sha: [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("") };
  });
  ok(dl.status === 200 && dl.sha === sha, `Download liefert identische Datei (SHA-256 ${dl.sha.slice(0, 12)}…)`);

  // Falscher Dateityp wird abgelehnt
  const bad = B.p.locator("section", { hasText: "Windows-App" }).first();
  await bad.getByPlaceholder("Version, z. B. 1.0.0").fill("0.0.1-bad");
  await bad.locator('input[type="file"]').setInputFiles({ name: "fake.exe", mimeType: "application/octet-stream", buffer: Buffer.from("not an exe") });
  ok(await B.p.getByText("kein gültiges Windows-Installer").first().waitFor({ timeout: 15_000 }).then(() => true).catch(() => false), "Ungültige EXE wird abgelehnt");

  // QR-Code: Link vom Desktop lesen und auf nicht angemeldeten Handys öffnen
  await B.ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  await B.p.goto(`${base}/downloads`, { waitUntil: "networkidle" });
  ok(await B.p.getByRole("img", { name: "QR-Code zur App-Installation" }).isVisible(), "QR-Code am Desktop sichtbar");
  await B.p.getByRole("button", { name: "Link kopieren" }).click();
  const installUrl = await B.p.evaluate(() => navigator.clipboard.readText());
  ok(/\/install\?t=\d{10}\./.test(installUrl), "QR-Link enthält signierten Token");
  await B.p.screenshot({ path: `${out}/apps-qr-desktop.png` });

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: "dark",
    userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36" });
  const pp = await phone.newPage();
  await pp.goto(installUrl, { waitUntil: "networkidle" });
  const dlBtn = pp.getByRole("link", { name: /Android-App laden/ });
  ok(await dlBtn.isVisible(), "Android ohne Login: Download-Knopf sichtbar");
  await pp.screenshot({ path: `${out}/apps-qr-android.png` });
  const href = await dlBtn.getAttribute("href");
  const r = await pp.request.get(`${base}${href}`);
  ok(r.status() === 200 && createHash("sha256").update(await r.body()).digest("hex") === sha, "Android ohne Login: APK über QR-Link geladen");
  ok((await pp.request.get(`${base}/api/app-downloads/android?t=${encodeURIComponent(installUrl.split("t=")[1].replace(/.$/, "x"))}`)).status() === 401, "Manipulierter Token wird abgelehnt");
  await pp.goto(`${base}/dashboard`, { waitUntil: "networkidle" });
  ok(pp.url().includes("/login"), "QR-Link gibt keinen Zugriff aufs Dashboard");
  await pp.goto(installUrl.replace(/.$/, "x"), { waitUntil: "networkidle" });
  ok(await pp.getByText("Link abgelaufen").isVisible(), "Ungültiger Link zeigt „Link abgelaufen“");
  await phone.close();

  const iphone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: "dark",
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1" });
  const ip = await iphone.newPage();
  await ip.goto(installUrl, { waitUntil: "networkidle" });
  ok(await ip.getByText("Zum Home-Bildschirm", { exact: true }).isVisible(), "iPhone ohne Login: Home-Bildschirm-Anleitung");
  await ip.screenshot({ path: `${out}/apps-qr-iphone.png` });
  await iphone.close();

  // Aufräumen: Test-APK entfernen
  await B.p.goto(`${base}/downloads`, { waitUntil: "networkidle" });
  B.p.once("dialog", (d) => d.accept());
  await card.getByRole("button", { name: "Datei entfernen" }).click();
  await B.p.getByText("Datei entfernt").waitFor({ timeout: 15_000 });
  ok(true, "Test-Datei wieder entfernt");
} finally {
  await browser.close();
}
