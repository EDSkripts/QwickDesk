"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { secureAction } from "@/lib/auth/action";
import { db } from "@/lib/server/db";

export const markNotificationRead = secureAction(null, z.object({ id: z.string() }), async ({ id }, user) => {
  await db.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
});

export const markAllNotificationsRead = secureAction(null, z.object({}), async (_i, user) => {
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/", "layout");
});

export const deleteReadNotifications = secureAction(null, z.object({}), async (_i, user) => {
  await db.notification.deleteMany({ where: { userId: user.id, readAt: { not: null } } });
  revalidatePath("/notifications");
});
