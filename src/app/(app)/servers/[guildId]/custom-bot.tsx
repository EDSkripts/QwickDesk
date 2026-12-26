"use client";

import { useRef, useState } from "react";
import { t as tt } from "@/lib/i18n";
import { Bot, ExternalLink, ImageUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmButton, FormRow } from "@/components/common/form";
import { Panel, Pill } from "@/components/common/page";
import { useAction } from "@/components/common/use-action";
import { removeCustomBot, saveCustomBot, updateCustomBotProfile } from "../actions";

type BotInfo = { name: string; avatar: string | null; applicationId: string; status: string; lastError: string | null; invite: string };

const STATUS: Record<string, { label: string; tone: "warning" | "success" | "danger" }> = {
  PENDING: { get label() { return tt("Gespeichert – startet mit dem Mehr-Server-Betrieb"); }, tone: "warning" },
  ONLINE: { label: "Online", tone: "success" },
  ERROR: { get label() { return tt("Fehler"); }, tone: "danger" },
};

const MAX_BYTES = 1_400_000;

export function CustomBotPanel({ guildId, bot, masterInvite }: { guildId: string; bot: BotInfo | null; masterInvite: string | null }) {
  const { run, pending } = useAction();
  const [mode, setMode] = useState<"master" | "own">(bot ? "own" : "master");
  const [token, setToken] = useState("");
  const [name, setName] = useState(bot?.name ?? "");
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const pickLogo = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type)) return toast.error(tt("Bitte PNG, JPG, GIF oder WebP wählen."));
    if (f.size > MAX_BYTES) return toast.error(tt("Bild zu groß (max. 1,4 MB)."));
    const r = new FileReader();
    r.onload = () => setPreview(String(r.result));
    r.readAsDataURL(f);
  };

  const st = bot ? STATUS[bot.status] ?? STATUS.PENDING! : null;

  return (
    <Panel title={tt("Welcher Bot läuft auf diesem Server?")} description={tt("Standard ist der QwickDesk-Bot. Mit einem eigenen Bot erscheint dein Name und dein Logo in Discord.")}>
      <div className="grid gap-2 sm:grid-cols-2">
        {([["master", tt("QwickDesk-Bot"), tt("Einfach einladen, sofort startklar.")], ["own", tt("Eigener Bot"), tt("Eigener Name und eigenes Logo.")]] as const).map(([k, t, d]) => (
          <button key={k} type="button" onClick={() => setMode(k)}
            className={`rounded-xl border p-4 text-left transition ${mode === k ? "mv-accent-glow border-white/40 bg-white/[0.06]" : "border-white/10 hover:border-white/25"}`}>
            <p className="font-medium">{t}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{d}</p>
          </button>
        ))}
      </div>

      {mode === "master" && (
        <div className="mt-5 space-y-3 text-sm">
          {bot && <p className="text-muted-foreground">{tt("Für diesen Server ist noch ein eigener Bot hinterlegt. Entferne ihn unten unter „Eigener Bot“, um wieder den QwickDesk-Bot zu nutzen.")}</p>}
          {masterInvite
            ? <Button asChild><a href={masterInvite} target="_blank" rel="noreferrer"><ExternalLink /> {tt("QwickDesk-Bot einladen")}</a></Button>
            : <p className="text-xs text-muted-foreground">{tt("Einladen-Link fehlt: DISCORD_CLIENT_ID ist nicht gesetzt.")}</p>}
        </div>
      )}

      {mode === "own" && !bot && (
        <div className="mt-5 space-y-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>{tt("Im")} <a className="underline" href="https://discord.com/developers/applications" target="_blank" rel="noreferrer">Discord Developer Portal</a> {tt("eine neue Anwendung anlegen, Name und Logo wählen.")}</li>
            <li>{tt("Unter „Bot“ die Intents")} <b>Server Members</b> {tt("und")} <b>Message Content</b> {tt("einschalten.")}</li>
            <li>{tt("„Reset Token“ klicken, Token kopieren und hier einfügen. Er wird verschlüsselt gespeichert und nie wieder angezeigt.")}</li>
          </ol>
          <FormRow label={tt("Bot-Token")} htmlFor="customToken">
            <div className="flex gap-2">
              <Input id="customToken" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={tt("Token einfügen")} />
              <Button disabled={!token.trim() || pending} onClick={() => run(() => saveCustomBot({ guildId, token }), { onSuccess: () => setToken("") })}>{tt("Prüfen & speichern")}</Button>
            </div>
          </FormRow>
        </div>
      )}

      {mode === "own" && bot && (
        <div className="mt-5 space-y-5">
          <div className="flex items-center gap-4 rounded-xl border border-white/10 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {preview || bot.avatar ? <img src={preview ?? bot.avatar!} alt="" className="size-16 rounded-full" /> : <div className="grid size-16 place-items-center rounded-full bg-white/[0.06]"><Bot className="size-7 text-muted-foreground" /></div>}
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold">{bot.name}</p>
              <p className="text-xs text-muted-foreground">{tt("Anwendungs-ID")} {bot.applicationId}</p>
              {st && <Pill tone={st.tone} dot className="mt-1.5">{st.label}</Pill>}
              {bot.lastError && <p className="mt-1 text-xs text-destructive">{bot.lastError}</p>}
            </div>
            <Button asChild variant="outline"><a href={bot.invite} target="_blank" rel="noreferrer"><ExternalLink /> {tt("Einladen")}</a></Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormRow label={tt("Name des Bots")} htmlFor="botName" hint={tt("Discord erlaubt nur wenige Namensänderungen pro Stunde.")}>
              <Input id="botName" value={name} maxLength={32} onChange={(e) => setName(e.target.value)} />
            </FormRow>
            <FormRow label="Logo" hint={tt("PNG, JPG, GIF oder WebP, max. 1,4 MB. Quadratisch sieht am besten aus.")}>
              <div className="flex gap-2">
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={(e) => pickLogo(e.target.files?.[0])} />
                <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}><ImageUp /> {tt("Bild wählen")}</Button>
                {preview && <Button type="button" variant="ghost" onClick={() => setPreview(null)}>{tt("Verwerfen")}</Button>}
              </div>
            </FormRow>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              disabled={pending || (name.trim() === bot.name && !preview)}
              onClick={() => run(() => updateCustomBotProfile({ guildId, username: name.trim() !== bot.name ? name.trim() : undefined, avatar: preview ?? undefined }), { onSuccess: () => setPreview(null) })}
            >
              {tt("Name & Logo bei Discord übernehmen")}
            </Button>
            <div className="flex gap-2">
              <ConfirmButton title={tt("Token ersetzen?")} description={tt("Der aktuelle Bot wird entfernt; danach kannst du einen neuen Token einfügen.")} variant="ghost" size="default" pending={pending} onConfirm={() => run(() => removeCustomBot({ guildId }))}>{tt("Token ersetzen")}</ConfirmButton>
              <ConfirmButton title={tt("Eigenen Bot entfernen?")} description={tt("Der Server nutzt danach wieder den QwickDesk-Bot. Den Bot selbst musst du in Discord vom Server entfernen.")} size="default" pending={pending} onConfirm={() => run(() => removeCustomBot({ guildId }))}><Trash2 /> {tt("Entfernen")}</ConfirmButton>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
