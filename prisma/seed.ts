/**
 * Ersteinrichtung – idempotent, kann beliebig oft ausgeführt werden.
 * Legt ausschließlich Konfiguration an (Rechte, Standardrollen, Kategorien, Fragen)
 * sowie den ersten Owner-Account aus SEED_OWNER_*. Es werden KEINE Beispiel-Betriebsdaten erzeugt.
 */
import "dotenv/config";
import { db } from "../src/lib/server/db";
import { ALL_PERMISSIONS, DEFAULT_ROLES, PERMISSIONS } from "../src/lib/permissions";
import { hashPassword, passwordPolicyError } from "../src/lib/server/password";

const TICKET_CATEGORIES = [
  { key: "general", label: "Allgemeiner Support", emoji: "💬", description: "Allgemeine Fragen und Anliegen", maxOpen: 30,
    panelText: "Du hast eine Frage oder brauchst Hilfe?\nÖffne hier ein Ticket und wir helfen dir so schnell wie möglich weiter." },
  { key: "technical", label: "Technischer Support", emoji: "🛠️", description: "Technische Probleme und Fehler", maxOpen: 20,
    panelText: "Du hast ein Problem mit einem unserer Mods oder Skripte?\nBeschreibe den Fehler möglichst genau – gerne mit Screenshots." },
  { key: "complaint", label: "Beschwerden", emoji: "⚠️", description: "Beschwerden über Spieler oder Teammitglieder", maxOpen: 10,
    panelText: "Du möchtest dich über einen Spieler oder ein Teammitglied beschweren?\nAlle Beschwerden werden vertraulich behandelt." },
  { key: "question", label: "Fragen", emoji: "❓", description: "Kurze Fragen an das Team", maxOpen: 0, panelText: null },
  { key: "team", label: "Team-Angelegenheiten", emoji: "👥", description: "Interne Team-Themen", maxOpen: 0, panelText: null },
  { key: "partnership", label: "Partnerschaften", emoji: "🤝", description: "Anfragen zu Partnerschaften", maxOpen: 5,
    panelText: "Du möchtest eine Partnerschaft mit Maavim Modding eingehen?\nStell dich und dein Projekt vor – wir melden uns bei dir!" },
  { key: "other", label: "Sonstiges", emoji: "📁", description: "Alles andere", maxOpen: 0, panelText: null },
];

const POSITIONS = [
  { key: "supporter", name: "Supporter", description: "Unterstützung der Community im Support" },
  { key: "moderator", name: "Moderator", description: "Moderation von Discord und Community" },
  { key: "developer", name: "Developer", description: "Entwicklung von Skripten und Systemen" },
  { key: "designer", name: "Designer", description: "Grafik, Medien und Design" },
  { key: "management", name: "Management", description: "Organisation und Teamführung" },
  { key: "other", name: "Sonstige Position", description: "Initiativbewerbung" },
];

const QUESTIONS: { label: string; type: "SHORT_TEXT" | "LONG_TEXT" | "NUMBER"; placeholder?: string; maxLength?: number }[] = [
  { label: "Wie heißt du?", type: "SHORT_TEXT", placeholder: "Vorname", maxLength: 80 },
  { label: "Wie alt bist du?", type: "NUMBER", maxLength: 3 },
  { label: "Welche Erfahrungen hast du?", type: "LONG_TEXT", maxLength: 1500 },
  { label: "Warum möchtest du Teil des Teams werden?", type: "LONG_TEXT", maxLength: 1500 },
  { label: "Wie viel Zeit kannst du investieren?", type: "SHORT_TEXT", placeholder: "z. B. 10 Stunden pro Woche", maxLength: 120 },
  { label: "Warum sollten wir dich auswählen?", type: "LONG_TEXT", maxLength: 1500 },
];

const DOC_CATEGORIES = ["Richtlinien", "Teamregeln", "Anleitungen", "Vorlagen", "Sonstiges"];

async function main() {
  console.log("[seed] Berechtigungen …");
  for (const key of ALL_PERMISSIONS) {
    const p = PERMISSIONS[key];
    await db.permission.upsert({ where: { key }, create: { key, label: p.label, group: p.group }, update: { label: p.label, group: p.group } });
  }

  console.log("[seed] Rollen …");
  for (const r of DEFAULT_ROLES) {
    const existing = await db.role.findUnique({ where: { name: r.name } });
    if (existing) {
      // Vollzugriffs-Rollen erhalten neu hinzugekommene Rechte automatisch; angepasste Rollen bleiben unverändert
      if (r.permissions === "ALL") await db.rolePermission.createMany({ data: ALL_PERMISSIONS.map((permissionKey) => ({ roleId: existing.id, permissionKey })), skipDuplicates: true });
      continue;
    }
    const perms = r.permissions === "ALL" ? ALL_PERMISSIONS : r.permissions;
    await db.role.create({
      data: {
        name: r.name,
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
    await db.ticketCategory.upsert({ where: { key: c.key }, create: { ...c, position: i }, update: {} });
    // Panel-Felder für bestehende Installationen einmalig ergänzen (nie selbst angepasste Werte überschreiben)
    await db.ticketCategory.updateMany({ where: { key: c.key, panelText: null, maxOpen: 0 }, data: { panelText: c.panelText, maxOpen: c.maxOpen } });
  }

  console.log("[seed] Bewerbungspositionen & Fragen …");
  for (const [i, p] of POSITIONS.entries()) {
    await db.applicationPosition.upsert({ where: { key: p.key }, create: { ...p, position: i }, update: {} });
  }
  if ((await db.applicationQuestion.count()) === 0) {
    await db.applicationQuestion.createMany({
      data: QUESTIONS.map((q, i) => ({ ...q, sortOrder: i, required: true })),
    });
  }

  console.log("[seed] Dokumentkategorien …");
  for (const [i, name] of DOC_CATEGORIES.entries()) {
    await db.documentCategory.upsert({ where: { name }, create: { name, position: i }, update: {} });
  }

  await db.discordSettings.upsert({
    where: { id: "default" },
    create: { id: "default", guildId: process.env.DISCORD_GUILD_ID || null, clientId: process.env.DISCORD_CLIENT_ID || null },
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
