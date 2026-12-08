import { ActionError } from "@/lib/auth/action";
import type { CurrentUser } from "@/lib/auth/dal";
import { OWNER_POSITION } from "@/lib/permissions";

/** Rollenhierarchie: Nur Owner dürfen gleich- oder höherrangige Rollen vergeben/verwalten. */
export function assertRoleBelow(user: CurrentUser, targetPosition: number, what = "diese Rolle") {
  if (user.role.position >= OWNER_POSITION) return;
  if (targetPosition >= user.role.position) {
    throw new ActionError(`Du kannst ${what} nicht verwalten – sie ist gleich- oder höherrangig als deine eigene.`);
  }
}

export const optionalString = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined);
