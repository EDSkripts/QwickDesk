"use server";

import { randomUUID } from "node:crypto";
import { t } from "@/lib/i18n";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { mainDb } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { isPlatformAdmin } from "@/lib/server/features";
import { loadPartners, savePartners } from "@/lib/server/partners";
import { deleteStoredFile } from "@/lib/server/storage";
import { MAX_PARTNERS, isSafeUrl, isValidLogo, type Partner } from "@/lib/site/partners";

async function team(userId: string) {
  if (!(await isPlatformAdmin(userId))) throw new ActionError(t("Nur das QwickDesk-Team kann Partner verwalten."));
}

async function log(user: Parameters<typeof actorOf>[0], summary: string, id: string) {
  await recordEvent({
    type: "partner_changed", category: "settings", module: "Partner", actor: actorOf(user), source: "WEB",
    summary, audit: { action: "update", entityType: "Partner", entityId: id },
  }, mainDb);
}

/** Hochgeladenes Logo löschen, wenn es nicht mehr gebraucht wird. */
async function dropUpload(logo: string | undefined, keep: Partner[]) {
  if (!logo?.startsWith("upload:") || keep.some((p) => p.logo === logo)) return;
  await deleteStoredFile(logo.slice("upload:".length));
}

const input = z.object({
  id: z.string().max(64).optional(),
  name: z.string().trim().min(2, "Name ist zu kurz").max(80),
  url: z.string().trim().max(300).refine(isSafeUrl, "Bitte eine Adresse mit https:// angeben"),
  logo: z.string().trim().max(300).refine(isValidLogo, "Bitte ein Logo hochladen"),
  description: z.string().trim().max(200).default(""),
  enabled: z.boolean().default(true),
});

export const savePartner = secureAction(null, input, async (data, user) => {
  await team(user.id);
  const list = await loadPartners();
  if (data.id) {
    const i = list.findIndex((p) => p.id === data.id);
    if (i < 0) throw new ActionError(t("Partner nicht gefunden."));
    const old = list[i];
    list[i] = { ...old, ...data, id: old.id };
    await savePartners(list, user.id);
    if (old.logo !== data.logo) await dropUpload(old.logo, list);
    await log(user, t("Partner „{0}“ geändert", data.name), old.id);
    return { ok: true, message: t("Partner gespeichert.") };
  }
  if (list.length >= MAX_PARTNERS) throw new ActionError(t("Höchstens {0} Partner.", MAX_PARTNERS));
  const p: Partner = { ...data, id: randomUUID() };
  await savePartners([...list, p], user.id);
  await log(user, t("Partner „{0}“ hinzugefügt", p.name), p.id);
  return { ok: true, message: t("Partner hinzugefügt.") };
});

const byId = z.object({ id: z.string().min(1).max(64) });

export const deletePartner = secureAction(null, byId, async ({ id }, user) => {
  await team(user.id);
  const list = await loadPartners();
  const p = list.find((x) => x.id === id);
  if (!p) throw new ActionError(t("Partner nicht gefunden."));
  const rest = list.filter((x) => x.id !== id);
  await savePartners(rest, user.id);
  await dropUpload(p.logo, rest);
  await log(user, t("Partner „{0}“ entfernt", p.name), id);
  return { ok: true, message: t("Partner entfernt.") };
});

export const togglePartner = secureAction(null, byId.extend({ enabled: z.boolean() }), async ({ id, enabled }, user) => {
  await team(user.id);
  const list = await loadPartners();
  const p = list.find((x) => x.id === id);
  if (!p) throw new ActionError(t("Partner nicht gefunden."));
  p.enabled = enabled;
  await savePartners(list, user.id);
  await log(user, t("Partner „{0}“ {1}", p.name, enabled ? "eingeblendet" : "ausgeblendet"), id);
  return { ok: true, message: enabled ? t("Partner wird angezeigt.") : t("Partner ausgeblendet.") };
});

export const movePartner = secureAction(null, byId.extend({ dir: z.enum(["up", "down"]) }), async ({ id, dir }, user) => {
  await team(user.id);
  const list = await loadPartners();
  const i = list.findIndex((x) => x.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return { ok: true };
  [list[i], list[j]] = [list[j], list[i]];
  await savePartners(list, user.id);
  return { ok: true };
});
