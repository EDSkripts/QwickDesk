"use server";

import { randomUUID } from "node:crypto";
import { t } from "@/lib/i18n";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { mainDb } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { isPlatformAdmin } from "@/lib/server/features";
import { loadMaintenances, saveMaintenances } from "@/lib/server/maintenance";
import { SERVICE_KEYS, type ServiceKey } from "@/lib/status/services";
import type { Maintenance } from "@/lib/status/maintenance";

/** Wie viele Wartungen gespeichert bleiben (älteste fallen weg). */
const KEEP = 50;

async function team(userId: string) {
  if (!(await isPlatformAdmin(userId))) throw new ActionError(t("Nur das QwickDesk-Team kann Wartungsarbeiten ankündigen."));
}

const iso = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Ungültiges Datum");
const input = z
  .object({
    title: z.string().trim().min(3, "Titel ist zu kurz").max(120),
    message: z.string().trim().max(1500).default(""),
    startsAt: iso,
    endsAt: iso,
    services: z.array(z.enum(SERVICE_KEYS as [ServiceKey, ...ServiceKey[]])).max(SERVICE_KEYS.length).default([]),
  })
  .refine((v) => Date.parse(v.endsAt) > Date.parse(v.startsAt), { message: "Das Ende muss nach dem Beginn liegen", path: ["endsAt"] })
  .refine((v) => Date.parse(v.endsAt) - Date.parse(v.startsAt) <= 7 * 24 * 3600_000, { message: "Eine Wartung darf höchstens 7 Tage dauern", path: ["endsAt"] });

async function log(user: Parameters<typeof actorOf>[0], summary: string, id: string) {
  await recordEvent({
    type: "maintenance_changed", category: "settings", module: "Wartungsarbeiten", actor: actorOf(user), source: "WEB",
    summary, audit: { action: "update", entityType: "Maintenance", entityId: id },
  }, mainDb);
}

export const createMaintenance = secureAction(null, input, async (data, user) => {
  await team(user.id);
  if (Date.parse(data.endsAt) < Date.now()) throw new ActionError(t("Das Ende liegt in der Vergangenheit."));
  const m: Maintenance = {
    id: randomUUID(), title: data.title, message: data.message,
    startsAt: new Date(data.startsAt).toISOString(), endsAt: new Date(data.endsAt).toISOString(),
    services: data.services, createdAt: new Date().toISOString(), canceledAt: null, completedAt: null,
  };
  const list = await loadMaintenances();
  await saveMaintenances([m, ...list].slice(0, KEEP), user.id);
  await log(user, t("Wartung „{0}“ angekündigt", m.title), m.id);
  return { ok: true, message: t("Wartung angekündigt – Statusseite, Dashboard und Discord zeigen sie in Kürze an.") };
});

const byId = z.object({ id: z.string().min(1).max(64) });

async function change(id: string, userId: string, fn: (m: Maintenance) => Maintenance | null) {
  await team(userId);
  const list = await loadMaintenances();
  const m = list.find((x) => x.id === id);
  if (!m) throw new ActionError(t("Wartung nicht gefunden."));
  const next = fn(m);
  await saveMaintenances(next ? list.map((x) => (x.id === id ? next : x)) : list.filter((x) => x.id !== id), userId);
  return m;
}

export const completeMaintenance = secureAction(null, byId, async ({ id }, user) => {
  const m = await change(id, user.id, (x) => ({ ...x, completedAt: new Date().toISOString() }));
  await log(user, t("Wartung „{0}“ als abgeschlossen markiert", m.title), id);
  return { ok: true, message: t("Wartung abgeschlossen.") };
});

export const cancelMaintenance = secureAction(null, byId, async ({ id }, user) => {
  const m = await change(id, user.id, (x) => ({ ...x, canceledAt: new Date().toISOString() }));
  await log(user, t("Wartung „{0}“ abgesagt", m.title), id);
  return { ok: true, message: t("Wartung abgesagt.") };
});

export const deleteMaintenance = secureAction(null, byId, async ({ id }, user) => {
  const m = await change(id, user.id, () => null);
  await log(user, t("Wartung „{0}“ gelöscht", m.title), id);
  return { ok: true, message: t("Wartung gelöscht.") };
});
