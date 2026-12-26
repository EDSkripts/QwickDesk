/**
 * Ersteinrichtung – idempotent, kann beliebig oft ausgeführt werden.
 * Legt ausschließlich Konfiguration an (Rechte, Standardrollen, Kategorien, Fragen)
 * sowie den ersten Owner-Account aus SEED_OWNER_*. Es werden KEINE Beispiel-Betriebsdaten erzeugt.
 */
import "dotenv/config";
import { db } from "../src/lib/server/db";
import { ALL_PERMISSIONS, DEFAULT_ROLES, PERMISSIONS } from "../src/lib/permissions";
import { DOC_CATEGORIES, PANEL_TEXTS, POSITIONS, QUESTIONS, TICKET_CATEGORIES } from "../src/lib/default-content";
import { translate } from "../src/lib/i18n";
import { setProcessLocale } from "../src/lib/i18n/register";
import { hashPassword, passwordPolicyError } from "../src/lib/server/password";

async function main() {
  // Sprache des Servers: neue Server Englisch, bestehende behalten ihre Einstellung
  const ds = await db.discordSettings.findUnique({ where: { id: "default" }, select: { botLocale: true } });
  const locale = (ds?.botLocale ?? "en") === "de" ? "de" : "en";
  setProcessLocale(locale);
  const L = (s: string) => translate(locale, s);

  console.log("[seed] Berechtigungen …");
  for (const key of ALL_PERMISSIONS) {
    const p = PERMISSIONS[key];
    await db.permission.upsert({ where: { key }, create: { key, label: p.label, group: p.group }, update: { label: p.label, group: p.group } });
  }

  console.log("[seed] Rollen …");
  for (const r of DEFAULT_ROLES) {
    const existing = await db.role.findUnique({ where: { name: L(r.name) } }) ?? await db.role.findUnique({ where: { name: r.name } });
    if (existing) {
      // Vollzugriffs-Rollen erhalten neu hinzugekommene Rechte automatisch; angepasste Rollen bleiben unverändert
      if (r.permissions === "ALL") await db.rolePermission.createMany({ data: ALL_PERMISSIONS.map((permissionKey) => ({ roleId: existing.id, permissionKey })), skipDuplicates: true });
      continue;
    }
    const perms = r.permissions === "ALL" ? ALL_PERMISSIONS : r.permissions;
    await db.role.create({
      data: {
        name: L(r.name),
        color: r.color,
        position: r.position,
        description: r.description,
        isSystem: r.name === "Owner",
        permissions: { create: perms.map((permissionKey) => ({ permissionKey })) },
      },
    });
  }

  console.log("[seed] Ticketkategorien …");
  for (const [i, c] of TICKET_CATEGORIES.entries()) {
    await db.ticketCategory.upsert({ where: { key: c.key }, create: { ...c, label: L(c.label), description: L(c.description), panelText: c.panelText && L(c.panelText), position: i }, update: {} });
    // Panel-Felder für bestehende Installationen einmalig ergänzen (nie selbst angepasste Werte überschreiben)
    await db.ticketCategory.updateMany({ where: { key: c.key, panelText: null, maxOpen: 0 }, data: { panelText: c.panelText && L(c.panelText), maxOpen: c.maxOpen } });
  }

  console.log("[seed] Bewerbungspositionen & Fragen …");
  for (const [i, p] of POSITIONS.entries()) {
    await db.applicationPosition.upsert({ where: { key: p.key }, create: { ...p, name: L(p.name), description: L(p.description), position: i }, update: {} });
  }
  if ((await db.applicationQuestion.count()) === 0) {
    await db.applicationQuestion.createMany({
      data: QUESTIONS.map((q, i) => ({ ...q, label: L(q.label), placeholder: q.placeholder && L(q.placeholder), sortOrder: i, required: true })),
    });
  }

  console.log("[seed] Dokumentkategorien …");
  if ((await db.documentCategory.count()) === 0) {
    await db.documentCategory.createMany({ data: DOC_CATEGORIES.map((name, i) => ({ name: L(name), position: i })) });
  }

  await db.discordSettings.upsert({
    where: { id: "default" },
    create: { id: "default", botLocale: locale, ...Object.fromEntries(Object.entries(PANEL_TEXTS).map(([k, v]) => [k, L(v)])), guildId: process.env.DISCORD_GUILD_ID || null, clientId: process.env.DISCORD_CLIENT_ID || null },
    update: {},
  });
  await db.botStatus.upsert({ where: { id: "bot" }, create: { id: "bot" }, update: {} });

  const ownerRole = await db.role.findUniqueOrThrow({ where: { name: "Owner" } });
  const hasOwner = await db.user.count({ where: { roleId: ownerRole.id } });
  if (!hasOwner) {
    const email = process.env.SEED_OWNER_EMAIL?.trim().toLowerCase();
    const username = process.env.SEED_OWNER_USERNAME?.trim() || "owner";
    const password = process.env.SEED_OWNER_PASSWORD ?? "";
    if (!email || !password) {
      console.warn("[seed] Kein Owner angelegt: SEED_OWNER_EMAIL und SEED_OWNER_PASSWORD in .env setzen und erneut ausführen.");
    } else {
      const policy = passwordPolicyError(password);
      if (policy) throw new Error(`SEED_OWNER_PASSWORD: ${policy}`);
      const user = await db.user.create({
        data: {
          email,
          username,
          firstName: "System",
          lastName: "Owner",
          passwordHash: await hashPassword(password),
          roleId: ownerRole.id,
          member: { create: { status: "ACTIVE", responsibilities: "Gesamtverantwortung" } },
        },
      });
      await db.auditLog.create({
        data: { actorLabel: "Setup", source: "SYSTEM", module: "Benutzer", action: "create", entityType: "User", entityId: user.id, summary: `Owner-Konto ${username} bei der Ersteinrichtung angelegt` },
      });
      console.log(`[seed] Owner-Konto „${username}“ (${email}) angelegt.`);
    }
  }
  console.log("[seed] Fertig.");
}

/** Als Promise exportiert, damit deploy/start.cjs auf das Ende warten kann. */
export default main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
