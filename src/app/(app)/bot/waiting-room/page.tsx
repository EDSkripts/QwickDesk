import type { Metadata } from "next";
import { t } from "@/lib/i18n";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { parseSupportHours } from "@/lib/support-hours";
import { ModuleHeader } from "../ui";
import { WaitingRoomEditor } from "./editor";

export const metadata: Metadata = { get title() { return t("Support-Warteraum"); } };

export default async function WaitingRoomPage() {
  const since = new Date();
  since.setDate(since.getDate() - 7);
  const [m, { channels, roles }, audio, waiting, handled, ds] = await Promise.all([
    loadModule("waitingRoom"),
    loadGuildCache(),
    db.botAsset.findMany({ where: { kind: "audio" }, orderBy: { createdAt: "asc" } }),
    db.supportWaitSession.findMany({ where: { handledAt: null, leftAt: null }, orderBy: { joinedAt: "asc" } }),
    db.supportWaitSession.findMany({ where: { joinedAt: { gte: since } }, orderBy: { joinedAt: "desc" }, take: 200 }),
    db.discordSettings.findUnique({ where: { id: "default" }, select: { supportHoursEnabled: true, supportHours: true } }),
  ]);
  const done = handled.filter((s) => s.handledAt);
  const avgWaitMin = done.length ? Math.round(done.reduce((n, s) => n + (s.handledAt!.getTime() - s.joinedAt.getTime()), 0) / done.length / 60_000) : null;
  return (
    <>
      <ModuleHeader moduleKey="waitingRoom" enabled={m.enabled} />
      <WaitingRoomEditor
        initial={m.config} channels={channels} roles={roles}
        ticketHours={ds?.supportHoursEnabled ? parseSupportHours(ds.supportHours) : null}
        audio={audio.map((a) => ({ id: a.id, name: a.name, kind: a.kind, size: a.size }))}
        waiting={waiting.map((w) => ({ id: w.id, userTag: w.userTag, joinedAt: w.joinedAt.toISOString() }))}
        stats={{ sessions: handled.length, handled: done.length, left: handled.filter((s) => s.leftAt && !s.handledAt).length, avgWaitMin }}
        recent={handled.slice(0, 10).map((s) => ({ id: s.id, userTag: s.userTag, joinedAt: s.joinedAt.toISOString(), handledByTag: s.handledByTag, waitMin: s.handledAt ? Math.max(0, Math.round((s.handledAt.getTime() - s.joinedAt.getTime()) / 60_000)) : null, left: !!s.leftAt && !s.handledAt }))}
      />
    </>
  );
}
