/**
 * Lädt alles, was das Ticket-Panel braucht (Texte, Kategorien inkl. offener Tickets, Logo, Banner).
 * Gemeinsam genutzt von Bot und Webhook-Vorschau.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/server/db";
import { readStoredFile } from "@/lib/server/storage";
import { BANNER_FILE, buildTicketPanel, LOGO_FILE, type PanelCategory } from "./ticket-panel";

const OPEN = ["OPEN", "IN_PROGRESS", "WAITING"] as const;

export async function loadPanelData() {
  const [s, cats, counts] = await Promise.all([
    db.discordSettings.findUnique({ where: { id: "default" } }),
    db.ticketCategory.findMany({ where: { active: true }, orderBy: { position: "asc" }, take: 25 }),
    db.ticket.groupBy({ by: ["categoryId"], where: { status: { in: [...OPEN] } }, _count: true }),
  ]);
  const settings = s ?? (await db.discordSettings.create({ data: { id: "default" } }));
  const categories: PanelCategory[] = cats.map((c) => ({
    id: c.id, label: c.label, emoji: c.emoji, description: c.description, panelText: c.panelText,
    maxOpen: c.maxOpen, blockWhenFull: c.blockWhenFull, open: counts.find((x) => x.categoryId === c.id)?._count ?? 0,
  }));

  const files: { name: string; data: Buffer }[] = [];
  if (settings.panelShowLogo) {
    // eigenes Logo aus den Bot-Dateien, sonst das QwickDesk-Logo
    const logo = settings.panelLogoAssetId ? await db.botAsset.findUnique({ where: { id: settings.panelLogoAssetId } }) : null;
    const custom = logo ? await readStoredFile(logo.storagePath).catch(() => null) : null;
    files.push({ name: LOGO_FILE, data: custom ?? (await readFile(path.resolve("public/brand/qwickdesk-logo.png"))) });
  }
  let hasBanner = false;
  if (settings.panelBannerAssetId) {
    const asset = await db.botAsset.findUnique({ where: { id: settings.panelBannerAssetId } });
    if (asset) {
      const data = await readStoredFile(asset.storagePath).catch(() => null);
      if (data) { files.push({ name: BANNER_FILE, data }); hasBanner = true; }
    }
  }
  return { settings, categories, files, hasBanner };
}

export async function renderPanel(opts: { serverName: string; interactive: boolean }) {
  const d = await loadPanelData();
  const payload = buildTicketPanel(d.settings, d.categories, { serverName: opts.serverName, interactive: opts.interactive, hasBanner: d.hasBanner, updatedAt: new Date() });
  return { ...payload, files: d.files, categories: d.categories };
}
