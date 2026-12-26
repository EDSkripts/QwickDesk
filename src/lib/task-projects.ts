/** Sichtbarkeit von Aufgaben-Projekten – reine Regeln (ohne Datenbank), auch für Tests. */
import { t } from "@/lib/i18n";
export type ProjectAccess = { visibility: "TEAM" | "PRIVATE" | "SHARED"; ownerId: string | null; memberIds: string[] };

export const PROJECT_VISIBILITY = {
  get TEAM() { return t("Ganzes Team"); },
  get PRIVATE() { return t("Nur ich (privat)"); },
  get SHARED() { return t("Bestimmte Personen"); },
} as const;

/** Wer ein Projekt (und damit seine Aufgaben) sieht. Auch Admins sehen private Projekte anderer nicht. */
export function canSeeProject(p: ProjectAccess, userId: string) {
  if (p.visibility === "TEAM") return true;
  if (p.ownerId === userId) return true;
  return p.visibility === "SHARED" && p.memberIds.includes(userId);
}

/** Wer das Projekt bearbeiten/löschen darf: Ersteller; Team-Projekte zusätzlich alle mit „Aufgaben verwalten“. */
export function canManageProject(p: ProjectAccess, userId: string, isTaskManager: boolean) {
  if (p.ownerId === userId) return true;
  return p.visibility === "TEAM" && isTaskManager;
}

/** Wer in einem Projekt Aufgaben bekommen darf */
export function canBeAssigned(p: ProjectAccess, userId: string) {
  return canSeeProject(p, userId);
}

/** Prisma-Filter: alle Projekte, die `userId` sehen darf */
export function visibleProjectWhere(userId: string) {
  return { OR: [{ visibility: "TEAM" as const }, { ownerId: userId }, { visibility: "SHARED" as const, members: { some: { userId } } }] };
}

/** Prisma-Filter: alle Aufgaben, die `userId` sehen darf (ohne Projekt = Team) */
export function visibleTaskWhere(userId: string) {
  return { OR: [{ projectId: null }, { project: visibleProjectWhere(userId) }] };
}
