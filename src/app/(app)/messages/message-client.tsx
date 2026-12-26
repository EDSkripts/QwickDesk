"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { MailOpen, PenSquare, Reply, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmButton, FormDialog, FormRow } from "@/components/common/form";
import { useAction } from "@/components/common/use-action";
import { deleteMessage, markMessageRead, sendMessage } from "./actions";

type U = { id: string; name: string };

function Compose({ users, open, onOpenChange, preset }: { users: U[]; open: boolean; onOpenChange: (o: boolean) => void; preset?: { id: string; subject: string } }) {
  const { run, pending } = useAction();
  const [filter, setFilter] = useState("");
  const shown = users.filter((u) => u.name.toLowerCase().includes(filter.toLowerCase()));
  return (
    <FormDialog
      key={preset?.id ?? "new"} open={open} onOpenChange={onOpenChange} title={t("Neue Nachricht")} submitLabel={t("Senden")} pending={pending} wide
      onSubmit={(fd) =>
        run(() => sendMessage({ recipientIds: fd.getAll("recipientIds").map(String), subject: String(fd.get("subject") ?? ""), body: String(fd.get("body") ?? ""), important: fd.get("important") === "on" }), { onSuccess: () => onOpenChange(false) })
      }
    >
      <FormRow label={t("Empfänger")}>
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("Filtern …")} className="mb-2 h-8" />
        <div className="grid max-h-40 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">
          {shown.map((u) => (
            <label key={u.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="recipientIds" value={u.id} defaultChecked={preset?.id === u.id} className="accent-white" /> {u.name}</label>
          ))}
          {!shown.length && <span className="text-xs text-muted-foreground">{t("Keine Treffer")}</span>}
        </div>
      </FormRow>
      <FormRow label={t("Betreff")} htmlFor="subject"><Input id="subject" name="subject" required maxLength={150} defaultValue={preset ? (preset.subject.startsWith("Re: ") ? preset.subject : `Re: ${preset.subject}`) : ""} /></FormRow>
      <FormRow label={t("Nachricht")} htmlFor="body"><Textarea id="body" name="body" required rows={8} maxLength={8000} /></FormRow>
      <label className="flex items-center gap-3 text-sm"><Switch name="important" /> {t("Als wichtig markieren")}</label>
    </FormDialog>
  );
}

export function ComposeButton({ users }: { users: U[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}><PenSquare /> {t("Neue Nachricht")}</Button>
      <Compose users={users} open={open} onOpenChange={setOpen} />
    </>
  );
}

export function MessageActions({ id, box, unread, reply, users }: { id: string; box: "inbox" | "sent"; unread: boolean; reply: { id: string; name: string; subject: string } | null; users: U[] }) {
  const { run, pending } = useAction();
  const router = useRouter();
  const [replyOpen, setReplyOpen] = useState(false);
  const marked = useRef<string | null>(null);
  useEffect(() => {
    if (unread && marked.current !== id) {
      marked.current = id;
      void markMessageRead({ id, read: true }).then(() => router.refresh());
    }
  }, [id, unread, router]);
  return (
    <div className="flex gap-1">
      {reply && <Button size="sm" variant="secondary" onClick={() => setReplyOpen(true)}><Reply /> {t("Antworten")}</Button>}
      {box === "inbox" && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => markMessageRead({ id, read: false }))}><MailOpen /> {t("Ungelesen")}</Button>}
      <ConfirmButton title={t("Nachricht löschen?")} variant="ghost" size="sm" pending={pending} onConfirm={() => run(() => deleteMessage({ id }), { onSuccess: () => router.push(`/messages?box=${box}`) })}><Trash2 /></ConfirmButton>
      {reply && <Compose users={users} open={replyOpen} onOpenChange={setReplyOpen} preset={{ id: reply.id, subject: reply.subject }} />}
    </div>
  );
}
