/**
 * Erzeugt alle App-Symbole aus dem vorhandenen Logo (public/brand/qwickdesk-zeichen.png):
 *  - public/app/…            PWA-Manifest (192/512, maskable)
 *  - apps/resources/…        Quelle für Android/iOS (Capacitor Assets) und Desktop (Electron)
 *
 *   node scripts/app-icons.mjs
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const SRC = "public/brand/qwickdesk-zeichen.png";
const BG = { r: 0, g: 0, b: 0, alpha: 1 };

mkdirSync("public/app", { recursive: true });
mkdirSync("apps/resources", { recursive: true });

const plain = (size, out) => sharp(SRC).resize(size, size).png().toFile(out);
/** Logo mit Sicherheitsrand auf schwarzem Grund (Android-/PWA-„maskable“, Splash) */
const padded = async (size, scale, out) => {
  const inner = Math.round(size * scale);
  const logo = await sharp(SRC).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toFile(out);
};

await Promise.all([
  plain(192, "public/app/icon-192.png"),
  plain(512, "public/app/icon-512.png"),
  padded(512, 0.72, "public/app/icon-maskable-512.png"),
  plain(1024, "apps/resources/icon.png"),
  plain(1024, "apps/resources/icon-only.png"),
  padded(1024, 0.72, "apps/resources/icon-foreground.png"),
  sharp({ create: { width: 1024, height: 1024, channels: 4, background: BG } }).png().toFile("apps/resources/icon-background.png"),
  padded(2732, 0.22, "apps/resources/splash.png"),
  padded(2732, 0.22, "apps/resources/splash-dark.png"),
]);
console.log("App-Symbole erzeugt.");
