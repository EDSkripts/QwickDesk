"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { recordEvent } from "@/lib/server/events";
import { removeRelease } from "@/lib/server/app-downloads";
import { APP_PLATFORMS, type AppPlatform } from "@/lib/app-platforms";

const platform = z.enum(Object.keys(APP_PLATFORMS) as [AppPlatform, ...AppPlatform[]]);

export const deleteAppRelease = secureAction("settings.manage", z.object({ platform }), async ({ platform }, user) => {
  const rel = await removeRelease(platform);
  if (!rel) throw new ActionError("Für diese Plattform ist keine Datei vorhanden.");
  await recordEvent({
    type: "app_release_deleted",
    category: "system",
    module: "Apps & Downloads",
    actor: { id: user.id, label: user.displayName },
    source: "WEB",
    summary: `${APP_PLATFORMS[platform].label}-App ${rel.version} entfernt`,
    audit: { action: "app_release_delete", entityType: "AppRelease", entityId: platform, oldValue: { version: rel.version, sha256: rel.sha256 } },
  });
  revalidatePath("/downloads");
  return { ok: true, message: "Datei entfernt" };
});
