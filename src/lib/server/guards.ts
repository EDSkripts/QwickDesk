import { ActionError } from "@/lib/auth/action";
import { t } from "@/lib/i18n";
import type { CurrentUser } from "@/lib/auth/dal";
import { OWNER_POSITION } from "@/lib/permissions";

/** Rollenhierarchie: Nur Owner dürfen gleich- oder höherrangige Rollen vergeben/verwalten. */
export function assertRoleBelow(user: CurrentUser, targetPosition: number, what = t("diese Rolle")) {
  if (user.role.position >= OWNER_POSITION) return;
  if (targetPosition >= user.role.position) {
    throw new ActionError(t("Du kannst {0} nicht verwalten – sie ist gleich- oder höherrangig als deine eigene.", what));
  }
}

export const optionalString = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined);
