"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Panel, Pill } from "@/components/common/page";
import { useAction } from "@/components/common/use-action";
import type { AccessControl } from "@/lib/server/access-control";
import { updateAccess } from "./actions";

function Row({ title, text, checked, disabled, onChange }: { title: string; text: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start justify-between gap-4">
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{text}</span>
      </span>
      <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} aria-label={title} className="mt-0.5 shrink-0" />
    </label>
  );
}

export function AccessAdmin({ access, signupConfigured }: { access: AccessControl; signupConfigured: boolean }) {
  const { run, pending } = useAction();
  const [message, setMessage] = useState(access.message);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel
        title={t("Registrierung")}
        actions={<Pill tone={access.signupLocked || access.maintenance || !signupConfigured ? "warning" : "success"}>{access.signupLocked || access.maintenance || !signupConfigured ? t("Geschlossen") : t("Offen")}</Pill>}
      >
        <Row
          title={t("Registrierung sperren")}
          text={t("Niemand kann ein neues Konto anlegen. Wer schon ein Konto hat, meldet sich weiter an.")}
          checked={access.signupLocked}
          disabled={pending}
          onChange={(signupLocked) => run(() => updateAccess({ signupLocked }))}
        />
        {!signupConfigured && <p className="mt-4 text-xs text-muted-foreground">{t("Auf diesem Server ist die Registrierung zusätzlich in der Konfiguration ausgeschaltet.")}</p>}
      </Panel>

      <Panel title={t("Wartungsmodus")} actions={<Pill tone={access.maintenance ? "warning" : "neutral"}>{access.maintenance ? t("An") : t("Aus")}</Pill>}>
        <Row
          title={t("Wartungsmodus einschalten")}
          text={t("Nur das QwickDesk-Team kommt ins Dashboard, alle anderen landen auf der Startseite und sehen dort ein Banner. Neue Registrierungen sind so lange gesperrt. Der Bot läuft in Discord weiter.")}
          checked={access.maintenance}
          disabled={pending}
          onChange={(maintenance) => run(() => updateAccess({ maintenance }))}
        />
        <div className="mt-5 space-y-2 border-t border-white/10 pt-5">
          <label htmlFor="access-message" className="block text-sm font-medium">{t("Text im Banner")}</label>
          <Textarea id="access-message" value={message} maxLength={500} rows={3} onChange={(e) => setMessage(e.target.value)} placeholder={t("Wir arbeiten gerade an QwickDesk. Das Dashboard ist bald wieder erreichbar, der Bot läuft auf deinem Server weiter.")} />
          <p className="text-xs text-muted-foreground">{t("Leer lassen für den Standardtext, der in beiden Sprachen erscheint.")}</p>
          <Button size="sm" disabled={pending || message.trim() === access.message} onClick={() => run(() => updateAccess({ message }))}>{t("Text speichern")}</Button>
        </div>
      </Panel>
    </div>
  );
}
