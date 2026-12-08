# Discord-Bot einrichten

## 1. Anwendung anlegen

1. <https://discord.com/developers/applications> → **New Application**.
2. **General Information:** *Application ID* → `DISCORD_CLIENT_ID`.
3. **Bot:** *Reset Token* → Token in `.env` als `DISCORD_BOT_TOKEN` **oder** im Dashboard unter *Discord → Einstellungen* (wird verschlüsselt gespeichert und hat Vorrang).
4. **Bot → Privileged Gateway Intents:** **Message Content Intent** aktivieren. Ohne ihn kann der Bot Ticket-Nachrichten nicht ins Web spiegeln.
5. Discord-Client: Entwicklermodus aktivieren → Rechtsklick auf den Server → *Server-ID kopieren* → `DISCORD_GUILD_ID`.

Genutzte Intents: `Guilds`, `GuildMessages`, `MessageContent`.

## 2. Bot einladen

OAuth2 → URL Generator, Scopes `bot` und `applications.commands`, Berechtigungen:

- Kanäle ansehen, Nachrichten senden, Links einbetten, Dateien anhängen, Nachrichtenverlauf lesen
- Kanäle verwalten (Ticket-Kanäle anlegen/archivieren, Berechtigungen setzen)
- Nachrichten verwalten
- Rollen verwalten (Rollen-Sync, Rollenvergabe bei angenommener Bewerbung)

**Rollenhierarchie:** Die Bot-Rolle muss in den Servereinstellungen **über** allen Rollen stehen, die sie vergeben oder entfernen soll.

## 3. Slash-Commands registrieren

```bash
npm run bot:deploy-commands
# Docker: docker compose run --rm bot npm run bot:deploy-commands
```

Registriert server-spezifisch (sofort verfügbar): `/ticket`, `/ticket-close`, `/ticket-claim`, `/ticket-add`, `/ticket-remove`, `/ticket-transcript`, `/bewerbung`, `/bewerbung-status`, `/termin`, `/team`, `/team-info`, `/task`, `/system-status`, `/setup`.

## 4. Einrichtung auf dem Server

Mit `/setup` (nur Administratoren) oder im Dashboard unter *Discord*:

- `/setup kanal zweck:<…>` im jeweiligen Kanal: Ticket-Log, Transcripts, Bewerbungen, Termine, Ankündigungen, Team-Benachrichtigungen, Bot-Log.
- `/setup panel` veröffentlicht das Ticketpanel (Kategorie-Auswahl) im aktuellen Kanal.
- `/setup info` zeigt den Konfigurationsstatus.
- Dashboard *Discord → Rollen:* Web-Rollen den Discord-Rollen zuordnen; Support-Rollen für Ticket-Zugriff festlegen.

## 5. Konten verknüpfen

Berechtigungen im Bot richten sich nach der **Web-Rolle** des verknüpften Kontos. Teammitglieder verknüpfen ihr Discord-Konto unter *Profil → Discord verbinden* (benötigt `DISCORD_CLIENT_SECRET`).

OAuth2-Redirect im Developer Portal eintragen:

```
${APP_URL}/api/auth/discord/callback
```

`DISCORD_OAUTH_ENABLED=true` erlaubt zusätzlich den Login mit Discord (nur für bereits verknüpfte Konten).

## Synchronisationsregeln

- Web → Discord läuft über eine Outbox-Tabelle, die der Bot abarbeitet (Wiederholung mit Backoff, max. 6 Versuche). Jeder Auftrag hat einen Deduplizierungsschlüssel.
- Discord → Web schreibt direkt über dieselben Service-Funktionen; Nachrichten sind über die Discord-Message-ID eindeutig – doppelte Events werden ignoriert.
- Änderungen mit Quelle *Discord* erzeugen nie Outbox-Aufträge → keine Sync-Schleifen.
- Fehlgeschlagene Aufträge sind unter *Einstellungen → Reports/Outbox* sichtbar und können erneut eingereiht werden.

## Fehlerbehebung

| Symptom | Ursache |
|---|---|
| Bot beendet sich: „Kein Bot-Token gefunden“ | Token weder in `.env` noch im Dashboard gesetzt |
| `Used disallowed intents` | Message Content Intent nicht aktiviert |
| Commands fehlen | `bot:deploy-commands` nicht ausgeführt oder falsche `DISCORD_GUILD_ID` |
| `Missing Permissions` bei Rollen | Bot-Rolle steht unter der Zielrolle |
| Bot-Status im Dashboard „offline“ | Kein Heartbeat seit > 90 Sekunden – Bot-Logs prüfen |
