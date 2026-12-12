# Discord-Bot einrichten

## 1. Anwendung anlegen

1. <https://discord.com/developers/applications> → **New Application**.
2. **General Information:** *Application ID* → `DISCORD_CLIENT_ID`.
3. **Bot:** *Reset Token* → Token in `.env` als `DISCORD_BOT_TOKEN` **oder** im Dashboard unter *Discord → Einstellungen* (wird verschlüsselt gespeichert und hat Vorrang).
4. **Bot → Privileged Gateway Intents:** **Message Content Intent** und **Server Members Intent** aktivieren. Ohne sie startet der Bot nicht (`Used disallowed intents`).
5. Discord-Client: Entwicklermodus aktivieren → Rechtsklick auf den Server → *Server-ID kopieren* → `DISCORD_GUILD_ID`.

Genutzte Intents: `Guilds`, `GuildMessages`, `MessageContent`*, `GuildMembers`*, `GuildMessageReactions`, `GuildModeration`, `GuildInvites`, `GuildVoiceStates`, `GuildExpressions` (Emoji-Ereignisse im Server-Log) (* privilegiert).

## 2. Bot einladen

OAuth2 → URL Generator, Scopes `bot` und `applications.commands`, Berechtigungen:

- Kanäle ansehen, Nachrichten senden, Links einbetten, Dateien anhängen, Nachrichtenverlauf lesen
- Kanäle verwalten (Ticket-Kanäle anlegen/archivieren, Berechtigungen setzen)
- Nachrichten verwalten
- Rollen verwalten (Rollen-Sync, Bewerbungen, Reaktionsrollen, Beitrittsrollen, Captcha)
- Reaktionen hinzufügen (Reaktionsrollen)
- Mitglieder kicken, Mitglieder bannen, Mitglieder in Timeout setzen (Moderation, Anti-Raid, Captcha)
- Server verwalten (Einladungsnachverfolgung – nur damit lassen sich Einladungen auslesen)
- Verbinden, Sprechen, Mitglieder verschieben (Support-Warteraum, temporäre Kanäle)
- Audit-Log anzeigen (Server-Log: wer hat gebannt, Rollen geändert, Kanäle bearbeitet …)

**Rollenhierarchie:** Die Bot-Rolle muss in den Servereinstellungen **über** allen Rollen stehen, die sie vergeben oder entfernen soll.

## 3. Slash-Commands registrieren

```bash
npm run bot:deploy-commands
# Docker: docker compose run --rm bot npm run bot:deploy-commands
```

Registriert server-spezifisch (sofort verfügbar): `/ticket`, `/ticket-close`, `/ticket-claim`, `/ticket-add`, `/ticket-remove`, `/ticket-transcript`, `/bewerbung`, `/bewerbung-status`, `/termin`, `/team`, `/team-info`, `/task`, `/system-status`, `/setup`, `/umfrage`, `/invites` sowie die Moderationsbefehle `/warn`, `/warnings`, `/timeout`, `/untimeout`, `/kick`, `/ban`, `/unban`, `/clear`, `/case`.

Der Bot registriert die Befehle beim Start und nach Änderungen an eigenen Befehlen (*Bot-Einstellungen → Benutzerdefinierte Befehle*) zusätzlich selbst – der Befehl oben ist nur für die Ersteinrichtung nötig.

## 4. Einrichtung auf dem Server

Mit `/setup` (nur Administratoren) oder im Dashboard unter *Discord*:

- `/setup kanal zweck:<…>` im jeweiligen Kanal: Ticket-Log, Transcripts, Bewerbungen, Termine, Ankündigungen, Team-Benachrichtigungen, Bot-Log.
- `/setup panel` veröffentlicht das Ticketpanel (Kategorie-Auswahl) im aktuellen Kanal.
- `/setup info` zeigt den Konfigurationsstatus.
- Dashboard *Discord → Rollen:* Web-Rollen den Discord-Rollen zuordnen; Support-Rollen für Ticket-Zugriff festlegen.

## 4a. Bot-Einstellungen im Dashboard

Alle Module liegen unter **Bot-Einstellungen** (`/bot`) und sind nur mit dem Recht **„Bot-Einstellungen & Module verwalten“** (`bot.configure`) erreichbar. Die Fallakte unter **Moderation** (`/moderation`) braucht `bot.moderate`. Jedes Modul wird oben rechts einzeln aktiviert; Änderungen übernimmt der Bot innerhalb weniger Sekunden.

| Modul | Hinweise |
|---|---|
| Ticket-Panel | Components-V2-Nachricht mit Logo, Kategorien, Hinweisen, Live-Auslastung und Banner |
| Begrüßung & Abschied | Kanal, Embed, Bild, DM, Beitrittsrollen (bei aktivem Captcha erst nach Verifizierung) |
| Reaktionsrollen | Buttons, Auswahlmenü oder Emoji-Reaktionen, optional nur eine Rolle |
| Moderation | Mod-Log, Mod-Rollen, Eskalationsstufen, Einladungs-/Link-/Wortfilter |
| Automatisierungen | Auto-Antworten (1×/Minute/Kanal), geplante Nachrichten mit Zeitzone |
| Benutzerdefinierte Befehle | max. 50; Namen eingebauter Befehle sind gesperrt |
| Einladungsnachverfolgung | braucht „Server verwalten“ |
| Umfragen | Dashboard oder `/umfrage`; Ende automatisch |
| Embed-Nachrichten | gesendete Nachrichten werden beim Speichern aktualisiert |
| Statistik-Kanäle | Discord erlaubt nur 2 Umbenennungen pro 10 Minuten – Intervall ≥ 10 Min. |
| Temporäre Kanäle | Hub-Sprachkanal → eigener Kanal, wird gelöscht, sobald er leer ist |
| Social Media | YouTube (Kanal-ID `UC…`) und RSS ohne Zugangsdaten; Twitch nur mit `TWITCH_CLIENT_ID`/`TWITCH_CLIENT_SECRET`; Instagram mit Zugangsschlüssel am Feed; TikTok mit `TIKTOK_CLIENT_KEY`/`TIKTOK_CLIENT_SECRET` + „Mit TikTok verbinden“ (siehe unten). Instagram/TikTok gehen alternativ über eine Feed-URL (z. B. rss.app) |
| Anti-Raid | Lockdown setzt `Nachrichten senden` für @everyone und stellt den vorherigen Zustand wieder her |
| Support-Warteraum | Musik via ffmpeg (`FFMPEG_PATH`, im Docker-Image enthalten); nur Musik mit Nutzungsrechten hochladen |
| Captcha | Rolle „Unverifiziert“ darf nur den Verifizierungskanal sehen; Nachricht unter *Captcha → Veröffentlichen* |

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
| `Used disallowed intents` | Message Content oder Server Members Intent nicht aktiviert |
| Einladungen werden nicht zugeordnet | Bot hat nicht „Server verwalten“ |
| Keine Wartemusik | Keine Titel in der Playlist, ffmpeg fehlt oder Bot darf nicht „Verbinden“/„Sprechen“ |
| Twitch-Feed meldet Fehler | `TWITCH_CLIENT_ID`/`TWITCH_CLIENT_SECRET` fehlen in der `.env` |
| Instagram-Feed: „Zugangsschlüssel abgelaufen“ | Neuen Schlüssel in der Meta-App erzeugen und im Feed eintragen |
| TikTok-Feed: „nicht verbunden“ / „neu verbinden“ | In der Feed-Liste „Mit TikTok verbinden“ klicken |
| Commands fehlen | `bot:deploy-commands` nicht ausgeführt oder falsche `DISCORD_GUILD_ID` |
| `Missing Permissions` bei Rollen | Bot-Rolle steht unter der Zielrolle |
| Bot-Status im Dashboard „offline“ | Kein Heartbeat seit > 90 Sekunden – Bot-Logs prüfen |

## Instagram und TikTok

Instagram und TikTok bieten keine offenen Feeds. Der Bot nutzt deshalb ihre offiziellen Schnittstellen.
Alle Zugangsschlüssel werden mit `APP_ENCRYPTION_KEY` verschlüsselt gespeichert und nie im Browser angezeigt.

**Instagram** (Instagram API mit Instagram-Login, Konto muss Business oder Creator sein):
1. Auf developers.facebook.com eine App anlegen, Typ „Business“, Produkt „Instagram“ → „API-Einrichtung mit Instagram-Login“.
2. Das Instagram-Konto als Tester hinzufügen und dort „Zugangsschlüssel generieren“.
3. Im Dashboard unter Bot-Einstellungen → Social Media → „+ Instagram“: Namen, Kanal und Zugangsschlüssel eintragen.
4. Der Schlüssel gilt 60 Tage. Der Bot erneuert ihn automatisch, solange der Feed aktiv ist.

**TikTok** (Display API):
1. Auf developers.tiktok.com eine App anlegen mit den Produkten „Login Kit“ und „Display API“ und den Scopes `user.info.basic` und `video.list`.
2. Als Redirect-URI `${APP_URL}/api/social/tiktok/callback` eintragen. Die App muss von TikTok freigegeben sein, im Sandbox-Modus nur für eingetragene Test-Konten.
3. `TIKTOK_CLIENT_KEY` und `TIKTOK_CLIENT_SECRET` in die `.env` eintragen und den Stack neu starten.
4. Im Dashboard „+ TikTok“, speichern und in der Liste auf „Mit TikTok verbinden“ klicken.

**Ohne App:** Bei beiden kann statt des Namens eine Feed-URL eines RSS-Dienstes eingetragen werden (z. B. rss.app). Dann ist kein Schlüssel nötig.


## Server-Log & Moderator-Kanal

Bot → Server-Log: Log-Kanal und optional Moderator-Kanal wählen, Ereignisse einzeln an- oder ausschalten.
Moderations-Ereignisse (Timeout, Bann, Kick, Honeypot) gehen in den Moderator-Kanal. Für „Von …“ braucht der Bot **Audit-Log anzeigen**.
Ticket-, Statistik- und temporäre Kanäle werden automatisch ausgelassen, damit der Log nicht vollläuft.

## Honeypot-Moderator

Einen Kanal anlegen, in den echte Mitglieder nicht schreiben (z. B. `#nicht-schreiben`), und unter Bot → Honeypot-Moderator auswählen.
Wer dort schreibt, wird automatisch entfernt (Standard: Softban = Bann + sofortige Entbannung, löscht die Nachrichten des letzten Tages).
Team-Mitglieder mit Moderationsrechten sind ausgenommen. Der Bot postet einen Warnhinweis in den Kanal.

## Willkommenskarte

Bot → Begrüßung & Abschied → Willkommenskarte: Bild mit Profilbild, Name und Mitgliedsnummer (Farben, Schrift, Deckkraft, eigenes Hintergrundbild).
Die Vorschau im Dashboard wird mit derselben Funktion gerendert wie die echte Karte. Im Docker-Image liefern `fontconfig` und `ttf-dejavu` die Schriften.

## KI-Assistent

Bot → KI-Assistent: Claude-API-Schlüssel von console.anthropic.com eintragen (wird geprüft und verschlüsselt gespeichert),
Wissen als Text anlegen oder Webseiten übernehmen, optional Websuche (auf bestimmte Domains begrenzbar).
Fragen im Discord per `/frage`, durch Erwähnen des Bots oder in eigenen KI-Kanälen. Abklingzeit und Tageslimit pro Person schützen vor hohen Kosten;
der Verlauf (Frage, Antwort, Tokens) steht im Dashboard. Kosten laufen über das Anthropic-Konto.
