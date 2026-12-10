import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "@/lib/auth/dal";
import { can } from "@/lib/permissions";

/** Dokument-Zugriff: documents.view + (keine Rollenbeschränkung ODER eigene Rolle freigegeben). Manager sehen alles. */
export function canSeeDocument(user: CurrentUser, doc: { allowedRoleIds: string[] }) {
  if (can(user.access, "documents.manage")) return true;
  if (!can(user.access, "documents.view")) return false;
  return doc.allowedRoleIds.length === 0 || doc.allowedRoleIds.includes(user.role.id);
}

export function documentWhere(user: CurrentUser): Prisma.DocumentWhereInput {
  if (can(user.access, "documents.manage")) return {};
  return { OR: [{ allowedRoleIds: { equals: [] } }, { allowedRoleIds: { array_contains: user.role.id } }] };
}
