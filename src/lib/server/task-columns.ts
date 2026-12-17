import "server-only";
import { db } from "./db";
import { LABELS } from "@/lib/format";

type Status = "OPEN" | "IN_PROGRESS" | "WAITING" | "DONE" | "CANCELLED";
export const DEFAULT_COLUMN_STATUSES: Status[] = ["OPEN", "IN_PROGRESS", "WAITING", "DONE", "CANCELLED"];

/** Spalten eines Reiters laden – beim ersten Aufruf die Standardspalten anlegen */
export async function ensureColumns(projectId: string | null) {
  const cols = await db.taskColumn.findMany({ where: { projectId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  if (cols.length) return cols;
  await db.taskColumn.createMany({ data: DEFAULT_COLUMN_STATUSES.map((s, i) => ({ projectId, title: LABELS.taskStatus[s], status: s, sortOrder: i * 10 })) });
  return db.taskColumn.findMany({ where: { projectId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
}

/** Spalte einer Aufgabe: gespeicherte Spalte, sonst erste Spalte mit passender Art, sonst erste Spalte */
export function columnFor<T extends { id: string; status: Status }>(task: { columnId: string | null; status: Status }, cols: T[]) {
  return cols.find((c) => c.id === task.columnId) ?? cols.find((c) => c.status === task.status) ?? cols[0];
}
