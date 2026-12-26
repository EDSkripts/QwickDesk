"use server";

import { z } from "zod";
import { t } from "@/lib/i18n";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { currentTenant, mainDb } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { IMPACT_LABEL, PHASE_LABEL, SERVICE_KEYS } from "@/lib/status/services";

/** Die Statusseite gehört zur ganzen Plattform – verwaltet wird sie nur in der Hauptverwaltung. */
function platformOnly() {
  if (currentTenant()) throw new ActionError(t("Die Statusseite wird nur in der Hauptverwaltung gepflegt."));
}

const impact = z.enum(["MINOR", "MAJOR", "CRITICAL", "MAINTENANCE"]);
const phase = z.enum(["INVESTIGATING", "IDENTIFIED", "MONITORING", "RESOLVED"]);
const services = z.array(z.enum(SERVICE_KEYS as [string, ...string[]])).min(1, "Mindestens einen Dienst auswählen").max(SERVICE_KEYS.length);

const createSchema = z.object({
  title: z.string().trim().min(3, "Titel zu kurz").max(160),
  impact,
  phase,
  services,
  message: z.string().trim().min(3, "Bitte eine kurze Beschreibung").max(4000),
});

export const createIncident = secureAction("settings.manage", createSchema, async (input, user) => {
  platformOnly();
  const now = new Date();
  const resolved = input.phase === "RESOLVED";
  const inc = await mainDb.statusIncident.create({
    data: {
      title: input.title, impact: input.impact, phase: input.phase, services: input.services, createdById: user.id,
      startedAt: now, resolvedAt: resolved ? now : null,
      updates: { create: { phase: input.phase, message: input.message, createdAt: now } },
    },
  });
  await recordEvent({
    type: "status_incident", category: "system", module: "Statusseite", actor: actorOf(user), source: "WEB",
    severity: input.impact === "MAINTENANCE" ? "INFO" : "WARNING",
    summary: `${IMPACT_LABEL[input.impact]} gemeldet: ${input.title}`,
    audit: { action: "create", entityType: "StatusIncident", entityId: inc.id, newValue: input },
  }, mainDb);
  return { ok: true, message: t("Auf der Statusseite veröffentlicht.") };
});

const updateSchema = z.object({ id: z.string().min(1), phase, message: z.string().trim().min(3, "Bitte eine kurze Nachricht").max(4000) });

export const addIncidentUpdate = secureAction("settings.manage", updateSchema, async (input, user) => {
  platformOnly();
  const inc = await mainDb.statusIncident.findUnique({ where: { id: input.id } });
  if (!inc) throw new ActionError(t("Störung nicht gefunden."));
  const now = new Date();
  const resolved = input.phase === "RESOLVED";
  await mainDb.statusIncident.update({
    where: { id: inc.id },
    data: { phase: input.phase, resolvedAt: resolved ? (inc.resolvedAt ?? now) : null, updates: { create: { phase: input.phase, message: input.message, createdAt: now } } },
  });
  await recordEvent({
    type: "status_incident", category: "system", module: "Statusseite", actor: actorOf(user), source: "WEB",
    severity: resolved ? "SUCCESS" : "INFO", summary: t("Statusseite: „{0}“ → {1}", inc.title, PHASE_LABEL[input.phase]),
    audit: { action: "update", entityType: "StatusIncident", entityId: inc.id, newValue: input },
  }, mainDb);
  return { ok: true, message: resolved ? t("Als behoben veröffentlicht.") : t("Update veröffentlicht.") };
});

export const deleteIncident = secureAction("settings.manage", z.object({ id: z.string().min(1) }), async (input, user) => {
  platformOnly();
  const inc = await mainDb.statusIncident.findUnique({ where: { id: input.id } });
  if (!inc) throw new ActionError(t("Störung nicht gefunden."));
  await mainDb.statusIncident.delete({ where: { id: inc.id } });
  await recordEvent({
    type: "status_incident", category: "system", module: "Statusseite", actor: actorOf(user), source: "WEB", severity: "WARNING",
    summary: t("Statusseite: „{0}“ gelöscht", inc.title), audit: { action: "delete", entityType: "StatusIncident", entityId: inc.id, oldValue: { title: inc.title } },
  }, mainDb);
  return { ok: true, message: t("Gelöscht.") };
});
