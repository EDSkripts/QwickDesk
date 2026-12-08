/**
 * Screenshots der laufenden Anwendung für Fortschritts-Reports.
 *
 *   npm run screenshots -- [--base http://localhost:3000] [--pages /dashboard,/tickets]
 *
 * Nutzt einen lokal installierten Chrome/Edge (playwright-core, kein Browser-Download).
 * Meldet sich mit SEED_OWNER_EMAIL / SEED_OWNER_PASSWORD aus der .env an – Zugangsdaten
 * werden weder ausgegeben noch in Screenshots/Reports übernommen (Passwortfeld ist maskiert).
 * Ausgabe: .data/screenshots/<Zeitstempel>/*.png (gitignored)
 */
import "dotenv/config";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser } from "playwright-core";

export const DEFAULT_PAGES = ["/", "/dashboard", "/tickets", "/applications", "/calendar", "/tasks", "/team", "/analytics", "/discord", "/settings"];

const PUBLIC_PAGES = new Set(["/", "/login", "/forgot-password"]);

const BROWSER_CANDIDATES = [
  process.env.SCREENSHOT_BROWSER,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/chromium-browser",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean) as string[];

function findBrowser() {
  const exe = BROWSER_CANDIDATES.find((p) => existsSync(p));
  if (!exe) throw new Error("Kein Chrome/Edge gefunden – SCREENSHOT_BROWSER in der .env auf die Programmdatei setzen.");
  return exe;
}

function fileNameFor(route: string) {
  return (route === "/" ? "landing" : route.replace(/^\//, "").replace(/[^a-z0-9]+/gi, "-")) + ".png";
}

export async function captureScreenshots(opts: { base?: string; pages?: string[]; outDir?: string } = {}) {
  const base = (opts.base ?? process.env.SCREENSHOT_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const pages = (opts.pages?.length ? opts.pages : DEFAULT_PAGES).map((p) => (p === "landing" ? "/" : p.startsWith("/") ? p : `/${p}`));
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const outDir = opts.outDir ?? path.resolve(".data/screenshots", stamp);
  await mkdir(outDir, { recursive: true });

  const health = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!health?.ok) throw new Error(`Anwendung unter ${base} nicht erreichbar – erst "npm run dev" bzw. "npm run start" starten.`);

  const identifier = process.env.SEED_OWNER_EMAIL?.trim() || process.env.SCREENSHOT_LOGIN?.trim();
  const password = process.env.SCREENSHOT_PASSWORD ?? process.env.SEED_OWNER_PASSWORD;
  const needsLogin = pages.some((p) => !PUBLIC_PAGES.has(p));

  let browser: Browser | null = null;
  const files: { route: string; file: string }[] = [];
  try {
    browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
    const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, colorScheme: "dark", locale: "de-DE" });
    const page = await context.newPage();

    const shoot = async (route: string) => {
      await page.goto(`${base}${route}`, { waitUntil: "networkidle", timeout: 60_000 });
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }).catch(() => undefined); // Dev-Indikator ausblenden
      await page.waitForTimeout(800); // Animationen/Charts ausklingen lassen
      const file = path.join(outDir, fileNameFor(route));
      await page.screenshot({ path: file, fullPage: false });
      files.push({ route, file });
    };

    // Öffentliche Seiten vor dem Login (angemeldet leiten sie ins Dashboard weiter)
    for (const route of pages.filter((p) => PUBLIC_PAGES.has(p))) await shoot(route);

    if (needsLogin) {
      if (!identifier || !password) throw new Error("Für Screenshots geschützter Seiten SEED_OWNER_EMAIL und SEED_OWNER_PASSWORD (oder SCREENSHOT_LOGIN/SCREENSHOT_PASSWORD) in der .env setzen.");
      await page.goto(`${base}/login`, { waitUntil: "networkidle" });
      await page.fill("#identifier", identifier);
      await page.fill("#password", password);
      await Promise.all([page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }), page.click('button[type="submit"]')]);
    }

    for (const route of pages.filter((p) => !PUBLIC_PAGES.has(p))) await shoot(route);
  } finally {
    await browser?.close();
  }
  return { outDir, files };
}

// Direkt ausgeführt (npm run screenshots)
if (process.argv[1] && path.basename(process.argv[1]).startsWith("screenshots")) {
  const { values } = parseArgs({ options: { base: { type: "string" }, pages: { type: "string" } } });
  captureScreenshots({ base: values.base, pages: values.pages?.split(",").map((s) => s.trim()).filter(Boolean) })
    .then(({ outDir, files }) => { console.log(`✔ ${files.length} Screenshots in ${outDir}`); })
    .catch((e) => { console.error("✖", e instanceof Error ? e.message : e); process.exit(1); });
}
