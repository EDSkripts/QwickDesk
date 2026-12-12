import type { Metadata } from "next";
import { db } from "@/lib/server/db";
import { loadGuildCache } from "@/lib/server/discord-cache";
import { loadModule } from "@/lib/server/bot-modules";
import { ModuleHeader } from "../ui";
import { SuggestionsEditor } from "./editor";

export const metadata: Metadata = { title: "Vorschläge" };

export default async function SuggestionsPage() {
  const [m, { channels, roles }, list] = await Promise.all([
    loadModule("suggestions"),
    loadGuildCache(),
    db.suggestion.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { votes: { select: { value: true } } } }),
  ]);
  return (
    <>
      <ModuleHeader moduleKey="suggestions" enabled={m.enabled} />
      <SuggestionsEditor
        initial={m.config} channels={channels} roles={roles}
        suggestions={list.map((s) => ({
          id: s.id, number: s.number, title: s.title, content: s.content, authorTag: s.authorTag, status: s.status,
          staffNote: s.staffNote, decidedByTag: s.decidedByTag, createdAt: s.createdAt.toISOString(), published: !!s.messageId,
          up: s.votes.filter((v) => v.value > 0).length, down: s.votes.filter((v) => v.value < 0).length,
        }))}
      />
    </>
  );
}
