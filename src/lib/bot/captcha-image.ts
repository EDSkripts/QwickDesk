/**
 * Captcha-Bild ohne Systemschriften: eigene 5×7-Pixelschrift als SVG, per sharp zu PNG gerendert.
 * Funktioniert damit auch in schlanken Docker-Images ohne installierte Fonts.
 */
import { randomInt } from "node:crypto";
import sharp from "sharp";

export const CAPTCHA_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXY23456789"; // ohne 0/O, 1/I, Z/2

const G: Record<string, string> = {
  A: "01110100011000111111100011000110001", B: "11110100011000111110100011000111110", C: "01111100001000010000100001000001111",
  D: "11110100011000110001100011000111110", E: "11111100001000011110100001000011111", F: "11111100001000011110100001000010000",
  G: "01111100001000010011100011000101111", H: "10001100011000111111100011000110001", J: "00111000100001000010000101001001100",
  K: "10001100101010011000101001001010001", L: "10000100001000010000100001000011111", M: "10001110111010110101100011000110001",
  N: "10001110011010110011100011000110001", P: "11110100011000111110100001000010000", Q: "01110100011000110001101011001001101",
  R: "11110100011000111110101001001010001", S: "01111100001000001110000010000111110", T: "11111001000010000100001000010000100",
  U: "10001100011000110001100011000101110", V: "10001100011000110001100010101000100", W: "10001100011000110101101011010101010",
  X: "10001100010101000100010101000110001", Y: "10001100010101000100001000010000100", Z: "11111000010001000100010001000011111",
  "2": "01110100010000100010001000100011111", "3": "11110000010000101110000010000111110", "4": "00010001100101010010111110001000010",
  "5": "11111100001111000001000011000101110", "6": "00110010001000011110100011000101110", "7": "11111000010001000100010000100001000",
  "8": "01110100011000101110100011000101110", "9": "01110100011000101111000010001001100",
};

export function randomCode(length: number) {
  return Array.from({ length }, () => CAPTCHA_ALPHABET[randomInt(CAPTCHA_ALPHABET.length)]).join("");
}

const r = (min: number, max: number) => min + Math.random() * (max - min);
const hue = () => `hsl(${Math.floor(r(0, 360))} 85% ${Math.floor(r(62, 78))}%)`;

export function captchaSvg(code: string) {
  const W = 120 + code.length * 52, H = 110, cell = 6.2;
  const parts: string[] = [`<rect width="${W}" height="${H}" rx="14" fill="#0f172a"/>`];
  for (let i = 0; i < 90; i++) parts.push(`<circle cx="${r(0, W).toFixed(1)}" cy="${r(0, H).toFixed(1)}" r="${r(0.6, 2.2).toFixed(1)}" fill="${hue()}" opacity="${r(0.25, 0.6).toFixed(2)}"/>`);
  for (let i = 0; i < 6; i++) parts.push(`<path d="M${r(0, W / 3).toFixed(0)} ${r(0, H).toFixed(0)} Q ${r(0, W).toFixed(0)} ${r(0, H).toFixed(0)} ${r((W * 2) / 3, W).toFixed(0)} ${r(0, H).toFixed(0)}" stroke="${hue()}" stroke-width="${r(1, 2.4).toFixed(1)}" fill="none" opacity="0.55"/>`);
  [...code].forEach((ch, idx) => {
    const g = G[ch];
    if (!g) return;
    const x0 = 60 + idx * 52 + r(-4, 4), y0 = 33 + r(-8, 8);
    const rot = r(-22, 22).toFixed(1), skew = r(-14, 14).toFixed(1), color = hue();
    const cells: string[] = [];
    for (let k = 0; k < 35; k++) {
      if (g[k] !== "1") continue;
      const cx = (k % 5) * cell + r(-0.8, 0.8), cy = Math.floor(k / 5) * cell + r(-0.8, 0.8);
      cells.push(`<rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${(cell + 0.6).toFixed(1)}" height="${(cell + 0.6).toFixed(1)}" rx="1.6"/>`);
    }
    parts.push(`<g fill="${color}" transform="translate(${x0.toFixed(1)} ${y0.toFixed(1)}) rotate(${rot} 15 22) skewX(${skew})">${cells.join("")}</g>`);
  });
  for (let i = 0; i < 3; i++) parts.push(`<line x1="0" y1="${r(20, H - 20).toFixed(0)}" x2="${W}" y2="${r(20, H - 20).toFixed(0)}" stroke="#0f172a" stroke-width="${r(2, 3.5).toFixed(1)}" opacity="0.8"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join("")}</svg>`;
}

export async function captchaPng(code: string) {
  return sharp(Buffer.from(captchaSvg(code))).png().toBuffer();
}
