# Master Bot – Gesamtwissen (Projektgedächtnis)

> Arbeitsname dieses Repositorys: **Master Bot**. Der Code stammt aus dem Projekt **NEXORA** – dem Team-Dashboard
> und Discord-Bot des **Maavim Modding Team** (live unter maavim-modding-team.de). Dieses Dokument fasst alles
> zusammen, was beim Aufbau gelernt, entschieden und eingerichtet wurde – damit jede:r (auch eine KI-Sitzung)
> ohne Vorwissen weiterarbeiten kann.
>
> **Keine Geheimnisse in diesem Repo.** Passwörter, Tokens, Webhook-URLs und Schlüssel liegen ausschließlich in
> `.env` (gitignored) bzw. verschlüsselt in der Datenbank. Nie in Code, Commits, Doku oder Chat schreiben.

---

## 1. Was ist das?

Ein **Web-Dashboard (Next.js)** plus **Discord-Bot (discord.js)** für ein Discord-Team:

| Bereich | Inhalt |
|---|---|
| Team | Mitglieder, Rollen & Rechte (RBAC), Abwesenheiten, Profile mit eigenem Farbverlauf |
| Organisation | Kalender (persönlich/geteilt, mit Tickets verknüpft), Aufgaben-Board (Projekte als Reiter, eigene Spalten), interner Chat (WhatsApp-Stil, private Chats), Ankündigungen, Dokumente |
| Support | Tickets (bidirektional mit Discord), Antwortvorlagen, Tebex-ID, Eskalation, Terminanfragen, Auto-Archiv |
| Bewerbungen | öffentliches Formular `/bewerben` + eigene Bewerbungsseite (separates Repo), Status-Abfrage per Nummer, Anhänge |
| Community | Vorschläge (Abstimmung, Thread, Team-Entscheidung), Bewertungen (1–5 Sterne) |
| Discord | Bot-Einstellungen, ~20 Module, Kanal/Rollen-Cache, „Veröffentlichen“-Knopf je Modul |
| Musik | separater Musik-Bot (eigenes Konto): Playlist, YouTube-Links, Radio (radio.de), Lautstärke/Überspringen im Chat |
| System | Analytics, Audit-Log, Benachrichtigungen (Ton wählbar, Push), Apps (Android, iOS, Windows, macOS), Backups |

## 2. Architektur

| Prozess | Ordner | Start | Aufgabe |
|---|---|---|---|
| web | `src/` | `npm run start` | Next.js 16 (App Router), Server Actions, API-Routen |
| bot | `bot/` | `npm run bot` | Haupt-Bot: Slash-Befehle, Module, Outbox-Abarbeitung |
| music | `music/` | eigener Dienst | Musik-Bot mit **eigenem** Discord-Konto/Token |
| worker | `worker/` | `npm run worker` | Report-Queue, Erinnerungen, Termin-Pings, Auto-Archiv, Aufbewahrung |
| db | – | MariaDB 10.11 | einzige Quelle der Wahrheit (Prisma 7) |

**Zentrale Muster**

- **Outbox** (`DiscordOutbox`): Das Dashboard schreibt Aufträge (`enqueueDiscord(type, payload, dedupeKey)`), der Bot
  arbeitet sie ab (`bot/outbox.ts`, Handler-Tabelle). Bekannte Typen: `ticket.*` (create_channel, message, status,
  assigned, rename, escalated, role_access, participant, transcript, event_ping, event_request, delete_channel),
  `application.*`, `event.*`, `task.assigned`, `announcement.post`, `role.sync*`, `guild.refresh`, `settings.reload`,
  `panel.*`, `module.publish`, `modules.reload`, `commands.sync`, `mod.action`, `captcha.publish`, `antiraid.unlock`,
  `social.check`, `stats.refresh`, `poll.*`, `suggestion.*`, `review.*`, `rr.publish`, `embed.send`, `message.delete`.
- **Server Actions**: immer über `secureAction(recht | [rechte], zodSchema, fn)` (Rechte-Array = „eines davon“),
  im Client über `useAction().run(...)`. Ereignisse/Audit mit `recordEvent`, Benachrichtigungen mit `notifyUsers`.
- **Bot-Knöpfe**: `customId` im Format `bereich:aktion:a:b` (z. B. `ticket:rsvp:<eventId>:<antwort>`), Routing in `bot/index.ts`.
- **Discord-Formular-Frist**: Interaktionen innerhalb von 3 Sekunden bestätigen (erst `deferReply`, dann arbeiten).
- **Module**: Katalog + zod-Schema je Modul in `src/lib/bot/modules.ts`, Editor unter `src/app/(app)/bot/<modul>/`,
  Laufzeit in `bot/modules/<modul>.ts`. „Veröffentlichen“ = speichern + `module.publish` + Rückmeldung (max. 15 s).
- **Ticket-Panel** nutzt bereits Discord **Components V2** (Container, Trennlinien, Media Gallery).
  Andere Panels (Vorschläge, Bewertungen, Captcha) sind klassische Embeds.
- **Designsystem**: Schwarz-Weiß im Stil von maavim.com, schwebende Glas-Menüleiste, Schrift Montserrat Alternates
  für das Logo. **Kein Orange.** Akzent = persönlicher Farbverlauf (CSS-Variablen `--accent-from/-to/-angle/-fg`,
  Klassen `mv-accent`, `mv-accent-text`, `mv-accent-glow`).

## 2a. Mehr-Server-Betrieb

Eine Datenbank pro Discord-Server, Weiche in `src/lib/server/db.ts`, Server-Dienst `npm run tenants`. Details: [MEHR_SERVER.md](MEHR_SERVER.md).

## 3. Datenmodell – wichtige Stellen

- `Ticket`: `subject` (umbenennbar), `extraDiscordIds` / `extraRoleIds` (zusätzlicher Kanalzugriff),
  `escalationLevel`, `discordChannelId`, `closedAt`/`archivedAt`.
- `DiscordSettings`: Panel-Design, Supportzeiten, `ticketCreatorCanClose`, `ticketAutoArchiveMinutes`,
  `ticketEscalation` (`[{ name, roleIds }]`, max. 5 Stufen), Ping-Rollen, Bot-Token (verschlüsselt).
- `CalendarEvent`: `visibility` (PRIVATE/geteilt), `ticketId` (Ticket-Termine sind **immer geteilt**),
  `ticketRsvp` (PENDING/ACCEPTED/DECLINED/MAYBE).
- `Task` + `TaskProject` (TEAM / PRIVATE / SHARED mit Mitgliedern) + `TaskColumn` (frei benennbar, je Reiter,
  `status` = Art der Spalte, Standardspalten werden beim ersten Öffnen angelegt).
- `ChatChannel` (privat mit `ChatMember`), `ChatMessage`, `ChatRead` (Lesestand → Lesehäkchen).
- `BotModule` (key, enabled, config JSON), `BotAsset` (Bilder/Audio), `DiscordGuild` (Cache von Kanälen/Rollen).

**Migrationen** werden von Hand geschrieben (`prisma/migrations/<zeitstempel>_<name>/migration.sql`) und lokal mit
`npx prisma db execute --file …` + `npx prisma migrate resolve --applied <name>` angewendet (nicht `migrate dev`).
Auf dem Server laufen sie beim Update automatisch (`migrate deploy`).

## 4. Bot-Module (Überblick)

Begrüßung & Abschied (Willkommenskarte), Reaktionsrollen, Moderation (Wortfilter, Strafen), Automatisierungen,
Benutzerdefinierte Befehle, Einladungsnachverfolgung, Umfragen, Vorschläge, Bewertungen, Embed-Nachrichten,
Statistik-Kanäle (Mitglieder, Menschen, Bots, Online, Online-Rekord, Boosts, Kanäle, Rollen, Tickets,
Teammitglieder + bis zu 8 Rollenzähler), Temporäre Kanäle, Social-Media-Benachrichtigungen (YouTube, Twitch,
Instagram, TikTok), Anti-Raid & Spam-Schutz, Captcha, Support-Warteraum (Musik, Öffnungszeiten, zwei Playlists),
Server-Log & Moderator-Kanal, Eingeschränkte Kanäle, Honeypot-Moderator, KI-Assistent, Rollen-Synchronisation.
Dazu: Ticket-Panel und Bewerbungs-Kanal.

## 5. Tickets – Abläufe

1. Ticket entsteht über das Panel (Kategorie-Auswahl) oder im Dashboard → Bot legt Kanal an (Status-Emoji im Namen,
   max. 2 Umbenennungen pro 10 Min. – minütlicher Abgleich holt nach).
2. Nachrichten werden in beide Richtungen synchronisiert (Anhänge lokal gespeichert, Antworten ohne Einbettung,
   Antworten auf Nachrichten mit Ping).
3. Werkzeuge im Dashboard: Status/Priorität/Kategorie/Bearbeiter, Vorlagen mit Platzhaltern
   (`{user}`, `{ticket}`, `{kategorie}`, `{bearbeiter}`, `{tebex}`), Emoji-Auswahl, Tebex-ID je Discord-Nutzer,
   Teilnehmer per Discord-ID, **Umbenennen** (Stift am Betreff; Bot setzt Kanalthema),
   **Eskalation** (Stufen in Bot-Einstellungen → Ticket-Panel; Rollen bekommen Zugriff + Ping; einzeln entfernbar
   oder „Eskalation zurücknehmen“; Support-Rollen behalten Grundzugriff), Termine planen.
4. **Terminanfrage**: Termin mit Ticket → Bot postet Anfrage mit Annehmen/Ablehnen/Vielleicht (nur der Ersteller),
   Antwort erscheint im Ticket und Kalender; am Termintag Ping an Ersteller + Bearbeiter (deutsche Zeit).
5. Schließen: einstellbar, ob der Ersteller selbst schließen darf. Nach dem Schließen Auto-Archiv (Standard 1 Min.):
   Transcript sichern, Kanal löschen.

## 6. Betrieb (Live)

- **VPS** (Docker Compose: web, bot, music, worker, db, caddy). Caddy macht HTTPS.
- **Auto-Update**: systemd-Timer `nexora-update` zieht etwa alle 2 Minuten `main`, baut und startet neu.
  Schlägt der Build fehl, läuft die alte Version weiter. Kontrolle: `journalctl -u nexora-update`
  (Zeile `[update] fertig: <commit>`).
- **Backups**: `nexora-backup.timer` jede Nacht 03:30 Uhr, behält 14 Sicherungen unter `/root/backups/`
  (DB-Dump, Uploads, Server-Env, Version). Vor jedem Deploy manuell: `systemctl start nexora-backup.service`.
  Achtung: Backups liegen auf demselben Server – regelmäßig eins herunterladen.
- **App-Installer** liegen in eigenem Volume `/data/app-downloads` (überleben Updates).
- **Bekanntes Netzproblem beim Hoster**: 15–30 % der ausgehenden DNS-Anfragen gehen verloren. Abgefangen durch
  DNS-Wiederholung + 10-Min-Zwischenspeicher in allen Diensten. Musik-Bot meldet sich nach Fehlschlag automatisch neu an.
- **Bewerbungsseite** läuft separat auf Plesk (eigenes Repo, Deploy von GitHub), spricht die öffentliche
  Bewerbungs-Schnittstelle des Dashboards an.
- Alte Plesk-Aufgabe (Health-Ping alle 5 Min.) ist deaktiviert – sie verschickte Fehler-Mails.

## 7. Arbeitsweise (vereinbart)

- **Immer auf Deutsch** antworten und dokumentieren (Code-Kommentare und Commit-Nachrichten ebenfalls Deutsch).
- **Erst lokal bauen, Screenshots zeigen, auf Freigabe warten** – erst dann committen, Backup, deployen, live prüfen.
- Nach jedem Deploy: **Report an den Discord-Webhook** mit Screenshots
  (`npm run report:progress -- --type <update|feature|fix|change|release> --title … --summary … --image … --commit`).
  Format des Reports nicht ohne Auftrag ändern. Webhook-URL nur in `.env` (`DISCORD_WEBHOOK_URL`).
- Nur selbst geänderte Dateien committen, mit expliziten Pfaden (nie pauschal `git add src`).
- Tokens (Bot, Musik-Bot, API-Schlüssel) trägt der Betreiber selbst im Dashboard ein – nie im Chat.
- Nie behaupten, etwas funktioniere, wenn es nicht getestet wurde; Discord-Seite immer getrennt erwähnen.
- Keine Testläufe, die in die Windows-Registry des Betreibers schreiben.

## 8. Lokale Entwicklung

```bash
npm install
cp .env.example .env          # Werte selbst setzen; SEED_OWNER_* = lokaler Login
npm run db:local              # MariaDB auf Port 33069
npx prisma migrate deploy && npm run db:seed
npm run dev                   # Dashboard
npm run typecheck && npm run lint && npm test && npm run build
```

Hinweise: Nach `prisma generate` den Dev-Server neu starten. Playwright-Skripte unter `.data/e2e/` (gitignored)
mit `MSYS_NO_PATHCONV=1 npx tsx …` starten; Login-Rate-Limit lokal: 10 Versuche / 15 Min.

## 9. Offene Ideen / nicht umgesetzt

- Einbettungen (Vorschläge, Bewertungen, Captcha …) auf das breite Components-V2-Layout mit Bannerbild umstellen
  (angeschaut, auf Wunsch zurückgestellt).
- Desktop-App in den Microsoft Store bringen (MSIX-Paket + Partner-Center-Konto nötig).
- Container laufen vermutlich in UTC – ältere Erinnerungstexte zeigen evtl. eine Stunde früher an
  (neue Texte nutzen fest Europe/Berlin).
- Automatische Löschfristen für KI-Protokolle, Tebex-IDs und Discord-Log-Nachrichten (Datenschutzerklärung nennt Platzhalter).
- Automatische Backup-Kopie an einen zweiten Ort.
- Umbenennung des Produkts (aktuell Arbeitsname „Master Bot“).

## 10. Verlauf

Die vollständige Entwicklungsgeschichte steht in der Git-Historie dieses Repositorys (`git log`), vom
Grundsystem (08.12.2026) bis zum Chat im WhatsApp-Stil (17.12.2026). Weitere Detail-Dokumente liegen in `docs/`.
