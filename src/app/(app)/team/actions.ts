"use server";

import { revalidatePath } from "next/cache";
import { t } from "@/lib/i18n";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord, notifyUsers } from "@/lib/server/notify";
import { hashPassword, passwordPolicyError } from "@/lib/server/password";
import { assertRoleBelow } from "@/lib/server/guards";
import { randomToken, sha256 } from "@/lib/server/crypto";
import { revokeAllSessions } from "@/lib/auth/session";
import { LABELS, displayName } from "@/lib/format";

const discordId = z.string().trim().regex(/^\d{17,20}$/, "Discord-ID muss 17–20 Ziffern haben").optional().or(z.literal("").transform(() => undefined));
const opt = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

const memberSchema = z.object({
  username: z.string().trim().min(2, "Benutzername zu kurz").max(32).regex(/^[\w.-]+$/, "Nur Buchstaben, Zahlen, . _ -"),
  email: z.string().trim().toLowerCase().email("Ungültige E-Mail-Adresse"),
  firstName: opt(60),
  lastName: opt(60),
  discordId,
  roleId: z.string().min(1, "Rolle wählen"),
  departmentId: opt(40),
  status: z.enum(["ACTIVE", "AWAY", "INACTIVE", "LEFT"]).default("ACTIVE"),
  joinedAt: z.coerce.date().optional(),
  responsibilities: opt(2000),
  notes: opt(5000),
  internalInfo: opt(5000),
  loginEnabled: z.boolean().default(true),
  password: opt(200),
});

async function syncDiscordRole(userId: string, discordUserId: string | null | undefined, fromRoleId: string | null, toRoleId: string) {
  if (!discordUserId) return;
  const settings = await db.discordSettings.findUnique({ where: { id: "default" } });
  if (!settings?.roleSyncEnabled) return;
  const [from, to] = await Promise.all([
    fromRoleId ? db.role.findUnique({ where: { id: fromRoleId } }) : null,
    db.role.findUnique({ where: { id: toRoleId } }),
  ]);
  await enqueueDiscord("role.sync", { userId, discordUserId, removeRoleId: from?.discordRoleId ?? null, addRoleId: to?.discordRoleId ?? null });
}

export const createMember = secureAction("team.manage", memberSchema, async (input, user) => {
  const role = await db.role.findUnique({ where: { id: input.roleId } });
  if (!role) throw new ActionError(t("Rolle nicht gefunden."));
  assertRoleBelow(user, role.position);

  const exists = await db.user.findFirst({
    where: { OR: [{ email: input.email }, { username: { equals: input.username } }, ...(input.discordId ? [{ discordId: input.discordId }] : [])] },
  });
  if (exists) throw new ActionError(t("E-Mail, Benutzername oder Discord-ID ist bereits vergeben."));

  if (input.password) {
    const err = passwordPolicyError(input.password);
    if (err) throw new ActionError(err);
  }

  const created = await db.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        username: input.username,
        email: input.email,
        firstName: input.firstName,
        lastName: input.lastName,
        discordId: input.discordId,
        roleId: role.id,
        loginEnabled: input.loginEnabled,
        passwordHash: input.password ? await hashPassword(input.password) : null,
        member: {
          create: {
            departmentId: input.departmentId,
            status: input.status,
            joinedAt: input.joinedAt ?? new Date(),
            responsibilities: input.responsibilities,
            notes: input.notes,
            internalInfo: input.internalInfo,
          },
        },
      },
      include: { member: true },
    });
    await recordEvent(
      {
        type: "member_added",
        category: "team",
        module: "Teamverwaltung",
        actor: actorOf(user),
        source: "WEB",
        severity: "SUCCESS",
        summary: t("Neues Teammitglied: {0} ({1})", displayName(u), role.name),
        fields: [{ name: t("Mitglied"), value: displayName(u) }, { name: t("Rolle"), value: role.name }],
        audit: { action: "create", entityType: "TeamMember", entityId: u.member!.id, targetUserId: u.id, newValue: { username: u.username, role: role.name, status: input.status } },
      },
      tx,
    );
    return u;
  });

  await syncDiscordRole(created.id, created.discordId, null, role.id);

  // Ohne Startpasswort: einmaligen Link zum Festlegen erzeugen (7 Tage gültig)
  let setupLink: string | undefined;
  if (input.loginEnabled && !input.password) {
    const token = randomToken(32);
    await db.passwordResetToken.create({ data: { id: sha256(token), userId: created.id, expiresAt: new Date(Date.now() + 7 * 86_400_000) } });
    setupLink = `${process.env.APP_URL ?? "http://localhost:3000"}/reset-password?token=${token}`;
  }
  revalidatePath("/team");
  return { ok: true, data: { id: created.member!.id, setupLink }, message: t("Teammitglied angelegt.") };
});

export const updateMember = secureAction("team.manage", memberSchema.extend({ memberId: z.string() }).omit({ password: true }), async (input, user) => {
  const member = await db.teamMember.findUnique({ where: { id: input.memberId }, include: { user: { include: { role: true } }, department: true } });
  if (!member) throw new ActionError(t("Mitglied nicht gefunden."));
  assertRoleBelow(user, member.user.role.position, t("dieses Mitglied"));
  const newRole = await db.role.findUnique({ where: { id: input.roleId } });
  if (!newRole) throw new ActionError(t("Rolle nicht gefunden."));
  if (newRole.id !== member.user.roleId) assertRoleBelow(user, newRole.position);

  const dup = await db.user.findFirst({
    where: {
      id: { not: member.userId },
      OR: [{ email: input.email }, { username: { equals: input.username } }, ...(input.discordId ? [{ discordId: input.discordId }] : [])],
    },
  });
  if (dup) throw new ActionError(t("E-Mail, Benutzername oder Discord-ID ist bereits vergeben."));

  const before = {
    username: member.user.username, email: member.user.email, role: member.user.role.name, department: member.department?.name ?? null,
    status: member.status, discordId: member.user.discordId, loginEnabled: member.user.loginEnabled,
  };
  const roleChanged = newRole.id !== member.user.roleId;

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: member.userId },
      data: {
        username: input.username, email: input.email, firstName: input.firstName ?? null, lastName: input.lastName ?? null,
        discordId: input.discordId ?? null, roleId: newRole.id, loginEnabled: input.loginEnabled,
      },
    });
    const updated = await tx.teamMember.update({
      where: { id: member.id },
      data: {
        departmentId: input.departmentId ?? null, status: input.status, joinedAt: input.joinedAt ?? member.joinedAt,
        responsibilities: input.responsibilities ?? null, notes: input.notes ?? null, internalInfo: input.internalInfo ?? null,
        leftAt: input.status === "LEFT" ? (member.leftAt ?? new Date()) : null,
      },
      include: { department: true },
    });
    const name = displayName({ ...member.user, firstName: input.firstName, lastName: input.lastName, username: input.username });
    await recordEvent(
      {
        type: roleChanged ? "role_changed" : "member_updated",
        category: roleChanged ? "roles" : "team",
        module: "Teamverwaltung",
        actor: actorOf(user),
        source: "WEB",
        summary: roleChanged ? t("Rolle von {0}: {1} → {2}", name, member.user.role.name, newRole.name) : t("Profil von {0} aktualisiert", name),
        fields: roleChanged ? [{ name: t("Mitglied"), value: name }, { name: t("Alt"), value: member.user.role.name }, { name: t("Neu"), value: newRole.name }] : [{ name: t("Mitglied"), value: name }],
        report: roleChanged || before.status !== input.status,
        audit: {
          action: "update", entityType: "TeamMember", entityId: member.id, targetUserId: member.userId, oldValue: before,
          newValue: { username: input.username, email: input.email, role: newRole.name, department: updated.department?.name ?? null, status: input.status, discordId: input.discordId ?? null, loginEnabled: input.loginEnabled },
        },
      },
      tx,
    );
    if (roleChanged) {
      await tx.memberRecord.create({
        data: {
          memberId: member.id, type: newRole.position > member.user.role.position ? "PROMOTION" : "DEMOTION",
          title: `${member.user.role.name} → ${newRole.name}`, fromRole: member.user.role.name, toRole: newRole.name, authorId: user.id,
        },
      });
      await notifyUsers([member.userId], { type: "role", title: t("Deine Rolle wurde auf „{0}“ geändert", newRole.name), link: "/profile" }, tx);
    }
  });

  if (!input.loginEnabled || input.status === "LEFT") await revokeAllSessions(member.userId);
  if (roleChanged) await syncDiscordRole(member.userId, input.discordId, member.user.roleId, newRole.id);
  revalidatePath("/team");
  revalidatePath(`/team/${member.id}`);
  return { ok: true, message: t("Änderungen gespeichert.") };
});

export const setMemberStatus = secureAction(
  "team.manage",
  z.object({ memberId: z.string(), status: z.enum(["ACTIVE", "AWAY", "INACTIVE", "LEFT"]) }),
  async ({ memberId, status }, user) => {
    const m = await db.teamMember.findUnique({ where: { id: memberId }, include: { user: { include: { role: true } } } });
    if (!m) throw new ActionError(t("Mitglied nicht gefunden."));
    if (m.userId === user.id) throw new ActionError(t("Du kannst deinen eigenen Status hier nicht ändern."));
    assertRoleBelow(user, m.user.role.position, t("dieses Mitglied"));
    const deactivate = status === "INACTIVE" || status === "LEFT";
    await db.$transaction(async (tx) => {
      await tx.teamMember.update({ where: { id: memberId }, data: { status, leftAt: status === "LEFT" ? new Date() : null } });
      await tx.user.update({ where: { id: m.userId }, data: { status: deactivate ? "INACTIVE" : "ACTIVE" } });
      await recordEvent(
        {
          type: status === "LEFT" ? "member_removed" : deactivate ? "member_deactivated" : "member_reactivated",
          category: "team",
          module: "Teamverwaltung",
          actor: actorOf(user),
          source: "WEB",
          severity: deactivate ? "WARNING" : "INFO",
          summary: `${displayName(m.user)}: Status ${LABELS.memberStatus[m.status]} → ${LABELS.memberStatus[status]}`,
          fields: [{ name: t("Mitglied"), value: displayName(m.user) }, { name: "Status", value: LABELS.memberStatus[status] }],
          audit: { action: "status", entityType: "TeamMember", entityId: memberId, targetUserId: m.userId, oldValue: { status: m.status }, newValue: { status } },
        },
        tx,
      );
    });
    if (deactivate) await revokeAllSessions(m.userId);
    revalidatePath("/team");
    revalidatePath(`/team/${memberId}`);
    return { ok: true, message: t("Status aktualisiert.") };
  },
);

/** Endgültiges Entfernen (DSGVO-Löschung). Protokolle bleiben mit Namen-Label erhalten, Verknüpfungen werden gelöst. */
export const deleteMember = secureAction(["team.manage", "users.manage"], z.object({ memberId: z.string(), confirm: z.enum(["LÖSCHEN", "DELETE"]) }), async ({ memberId }, user) => {
  const m = await db.teamMember.findUnique({ where: { id: memberId }, include: { user: { include: { role: true } } } });
  if (!m) throw new ActionError(t("Mitglied nicht gefunden."));
  if (m.userId === user.id) throw new ActionError(t("Du kannst dich nicht selbst löschen."));
  assertRoleBelow(user, m.user.role.position, t("dieses Mitglied"));
  const name = displayName(m.user);
  await db.$transaction(async (tx) => {
    await recordEvent(
      {
        type: "member_removed", category: "team", module: "Teamverwaltung", actor: actorOf(user), source: "WEB", severity: "WARNING",
        summary: t("Teammitglied {0} wurde endgültig entfernt", name), fields: [{ name: t("Mitglied"), value: name }],
        audit: { action: "delete", entityType: "TeamMember", entityId: memberId, oldValue: { username: m.user.username, role: m.user.role.name } },
      },
      tx,
    );
    await tx.user.delete({ where: { id: m.userId } });
  });
  revalidatePath("/team");
  return { ok: true, message: t("{0} wurde entfernt.", name) };
});

export const addMemberRecord = secureAction(
  "team.records",
  z.object({
    memberId: z.string(),
    type: z.enum(["PROMOTION", "DEMOTION", "WARNING", "FEEDBACK", "REVIEW", "TRAINING", "TALK", "NOTE"]),
    title: z.string().trim().min(2, "Titel zu kurz").max(160),
    content: opt(5000),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    occurredAt: z.coerce.date().optional(),
  }),
  async (input, user) => {
    const m = await db.teamMember.findUnique({ where: { id: input.memberId }, include: { user: true } });
    if (!m) throw new ActionError(t("Mitglied nicht gefunden."));
    const name = displayName(m.user);
    await db.$transaction(async (tx) => {
      const rec = await tx.memberRecord.create({
        data: { memberId: m.id, type: input.type, title: input.title, content: input.content, rating: input.rating, occurredAt: input.occurredAt ?? new Date(), authorId: user.id },
      });
      await recordEvent(
        {
          type: `record_${input.type.toLowerCase()}`, category: "team", module: "Mitarbeiterentwicklung", actor: actorOf(user), source: "WEB",
          severity: input.type === "WARNING" ? "WARNING" : "INFO",
          summary: t("{0} für {1}: {2}", LABELS.recordType[input.type], name, input.title),
          fields: [{ name: t("Mitglied"), value: name }, { name: t("Art"), value: LABELS.recordType[input.type] }],
          report: ["PROMOTION", "DEMOTION", "WARNING"].includes(input.type),
          audit: { action: "record", entityType: "MemberRecord", entityId: rec.id, targetUserId: m.userId, newValue: { type: input.type, title: input.title } },
        },
        tx,
      );
      if (input.type !== "NOTE") {
        await notifyUsers([m.userId], { type: "record", title: t("Neuer Eintrag: {0}", LABELS.recordType[input.type]), body: input.title, link: "/profile" }, tx);
      }
    });
    revalidatePath(`/team/${m.id}`);
    return { ok: true, message: t("Eintrag gespeichert.") };
  },
);

export const deleteMemberRecord = secureAction("team.records", z.object({ id: z.string() }), async ({ id }, user) => {
  const rec = await db.memberRecord.findUnique({ where: { id }, include: { member: { include: { user: true } } } });
  if (!rec) throw new ActionError(t("Eintrag nicht gefunden."));
  await db.$transaction(async (tx) => {
    await tx.memberRecord.delete({ where: { id } });
    await recordEvent(
      {
        type: "record_deleted", category: "team", module: "Mitarbeiterentwicklung", actor: actorOf(user), source: "WEB",
        summary: t("Eintrag „{0}“ bei {1} gelöscht", rec.title, displayName(rec.member.user)), report: false,
        audit: { action: "delete", entityType: "MemberRecord", entityId: id, targetUserId: rec.member.userId, oldValue: { type: rec.type, title: rec.title } },
      },
      tx,
    );
  });
  revalidatePath(`/team/${rec.memberId}`);
  return { ok: true, message: t("Eintrag gelöscht.") };
});

export const adminResetPassword = secureAction("users.manage", z.object({ memberId: z.string() }), async ({ memberId }, user) => {
  const m = await db.teamMember.findUnique({ where: { id: memberId }, include: { user: { include: { role: true } } } });
  if (!m) throw new ActionError(t("Mitglied nicht gefunden."));
  assertRoleBelow(user, m.user.role.position, t("dieses Mitglied"));
  const token = randomToken(32);
  await db.passwordResetToken.create({ data: { id: sha256(token), userId: m.userId, expiresAt: new Date(Date.now() + 24 * 3_600_000) } });
  await recordEvent({
    type: "password_reset_link", category: "security", module: "Benutzerverwaltung", actor: actorOf(user), source: "WEB", severity: "SECURITY",
    summary: t("Passwort-Link für {0} erstellt", displayName(m.user)), fields: [{ name: t("Konto"), value: m.user.username }],
    audit: { action: "password_link", entityType: "User", entityId: m.userId, targetUserId: m.userId },
  });
  return { ok: true, data: { link: `${process.env.APP_URL ?? "http://localhost:3000"}/reset-password?token=${token}` }, message: t("Link erstellt (24 h gültig).") };
});

export const adminRevokeSessions = secureAction("users.manage", z.object({ memberId: z.string() }), async ({ memberId }, user) => {
  const m = await db.teamMember.findUnique({ where: { id: memberId }, include: { user: { include: { role: true } } } });
  if (!m) throw new ActionError(t("Mitglied nicht gefunden."));
  assertRoleBelow(user, m.user.role.position, t("dieses Mitglied"));
  await revokeAllSessions(m.userId);
  await recordEvent({
    type: "sessions_revoked", category: "security", module: "Benutzerverwaltung", actor: actorOf(user), source: "WEB", severity: "SECURITY",
    summary: t("Alle Sessions von {0} widerrufen", displayName(m.user)), fields: [{ name: t("Konto"), value: m.user.username }],
    audit: { action: "revoke_sessions", entityType: "User", entityId: m.userId, targetUserId: m.userId },
  });
  revalidatePath(`/team/${memberId}`);
  return { ok: true, message: t("Alle Sessions wurden widerrufen.") };
});
