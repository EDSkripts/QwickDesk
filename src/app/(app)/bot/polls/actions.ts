"use server";

import { z } from "zod";
import { ActionError, secureAction } from "@/lib/auth/action";
import { actorOf } from "@/lib/auth/dal";
import { db } from "@/lib/server/db";
import { recordEvent } from "@/lib/server/events";
import { enqueueDiscord } from "@/lib/server/notify";

export const createPoll = secureAction(
  "bot.configure",
  z.object({
    question: z.string().trim().min(3).max(250),
    options: z.array(z.string().trim().min(1).max(80)).min(2, "Mindestens zwei Antworten").max(10, "Höchstens zehn Antworten"),
    channelId: z.string().regex(/^\d{17,20}$/, "Bitte einen Kanal wählen"),
    multiple: z.boolean(),
    durationH: z.number().int().min(0).max(24 * 30),
  }),
  async ({ question, options, channelId, multiple, durationH }, user) => {
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) throw new ActionError("Antworten müssen unterschiedlich sein.");
    const poll = await db.poll.create({
      data: { question, options, channelId, multiple, endsAt: durationH ? new Date(Date.now() + durationH * 3_600_000) : null, createdById: user.discordId, createdByTag: user.displayName },
    });
    await enqueueDiscord("poll.publish", { pollId: poll.id }, `poll-publish:${poll.id}`);
    await recordEvent({ type: "poll_created", category: "communication", module: "Umfragen", actor: actorOf(user), source: "WEB", summary: `Umfrage „${question}“ erstellt`, audit: { action: "create", entityType: "Poll", entityId: poll.id } });
    return { ok: true, message: "Umfrage wird gepostet, sobald der Bot online ist." };
  },
);

export const closePoll = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const p = await db.poll.findUnique({ where: { id } });
  if (!p || p.closedAt) throw new ActionError("Umfrage nicht gefunden oder bereits beendet.");
  await db.poll.update({ where: { id }, data: { closedAt: new Date() } });
  await enqueueDiscord("poll.render", { pollId: id }, `poll-render:${id}:closed`);
  await recordEvent({ type: "poll_closed", category: "communication", module: "Umfragen", actor: actorOf(user), source: "WEB", report: false, summary: `Umfrage „${p.question}“ beendet` });
  return { ok: true, message: "Umfrage beendet." };
});

export const deletePoll = secureAction("bot.configure", z.object({ id: z.string() }), async ({ id }, user) => {
  const p = await db.poll.findUnique({ where: { id } });
  if (!p) throw new ActionError("Nicht gefunden.");
  await db.poll.delete({ where: { id } });
  if (p.messageId) await enqueueDiscord("message.delete", { channelId: p.channelId, messageId: p.messageId }, `msg-delete:${p.messageId}`);
  await recordEvent({ type: "poll_deleted", category: "communication", module: "Umfragen", actor: actorOf(user), source: "WEB", report: false, summary: `Umfrage „${p.question}“ gelöscht`, audit: { action: "delete", entityType: "Poll", entityId: id } });
  return { ok: true, message: "Gelöscht." };
});
