# Architektur

```
Browser ──► Next.js (web) ──► MariaDB ◄── Bot (discord.js) ◄──► Discord
                 │                 ▲  ▲
                 │                 │  └── Worker (Reports, Erinnerungen, Aufbewahrung) ──► DISCORD_WEBHOOK_URL
                 └─ DiscordOutbox ─┘
```

- `src/app/` – App Router: `page.tsx` öffentliche Landingpage, `(auth)` Login/Passwort-Reset, `(app)` geschützter Bereich, `api/` Routen (Auth, Uploads, Dateien, Transcripts, Health).
- `src/lib/services/` – Domänenlogik (Tickets, Bewerbungen), gemeinsam genutzt von Web und Bot.
- `src/lib/server/` – DB, Sessions/Passwörter, Krypto, Rate-Limit, Events/Audit, Reporting, Einstellungen.
- `src/lib/auth/` – `secureAction()` (Session + Recht + zod-Validierung + Fehlerbehandlung für jede Server-Action), Discord-OAuth.
- `bot/` – Interaktionen, Slash-Commands, Outbox-Verarbeitung, Sync.
- `worker/` – Hintergrundjobs.
- `prisma/` – Schema, Migrationen, idempotenter Seed.

## Entscheidungen (ADR)

**ADR-001 – Eine Datenbank als Wahrheit, Outbox für Web → Discord.**
Das Web spricht nie direkt mit Discord. Schreibende Web-Aktionen legen `DiscordOutbox`-Aufträge an (eindeutiger `dedupeKey`), der Bot beansprucht sie atomar, arbeitet sie ab und wiederholt mit Backoff (max. 6 Versuche). So bleibt das Web funktionsfähig, wenn der Bot offline ist.

**ADR-002 – Schleifenfreie Synchronisation.**
Jede Änderung trägt eine Quelle (`WEB`, `DISCORD`, `SYSTEM`). Änderungen mit Quelle `DISCORD` erzeugen keine Outbox-Aufträge. Discord-Nachrichten werden über die eindeutige `discordMessageId` gespeichert; doppelte Gateway-Events scheitern am Unique-Index und werden ignoriert.

**ADR-003 – `cacheComponents: false`.**
Nahezu alle Seiten sind session- und rechteabhängig und müssen pro Request aktuell sein. Statisches Prerendering/Component-Caching bringt hier keinen Nutzen und erhöht das Risiko, personalisierte Daten zu cachen.

**ADR-004 – Serverseitige Sessions.**
Session-Token liegen nur im HttpOnly-Cookie; in der DB wird ausschließlich der SHA-256-Hash gespeichert. Sessions sind einzeln widerrufbar; beim Passwortwechsel können alle anderen Sessions beendet werden.

**ADR-005 – Ereignis-Pipeline.**
`recordEvent()` schreibt Audit-Log, System-Ereignis und (falls Kategorie aktiv) Report-Queue in einem Schritt und entfernt sensible Felder. Der Worker versendet Reports mit Deduplizierung und Retry.

**ADR-006 – Secrets.**
Der Report-Webhook existiert nur als Umgebungsvariable. Der Bot-Token kann im Dashboard hinterlegt werden; er wird AES-256-GCM-verschlüsselt gespeichert und nur maskiert angezeigt.


**ADR-007 – Apps als Hüllen um dasselbe Dashboard, Echtzeit über SSE.**
Android/iOS (Capacitor), Desktop (Electron) und die PWA laden das Dashboard vom Server statt eine zweite Oberfläche oder Datenbank zu pflegen. `/api/live` erkennt Änderungen über einen gemeinsamen DB-Takt (auch aus Bot/Worker) und sendet nur eine Versionskennung; Clients laden mit eigenen Rechten neu. Offline-Aktionen puffert Next.js (`experimental.useOffline`). Details: [APPS.md](APPS.md).

## Tests

`npm test` (Vitest) deckt Wiederholungsregeln, Sicherheitsfunktionen (Hashing, Verschlüsselung, Secret-Bereinigung), Report-Aufbereitung und Bewerbungsformular-Validierung sowie Integrationsabläufe gegen eine echte Datenbank ab (Ticket-Sync-Idempotenz, keine Sync-Schleifen, Outbox-Deduplizierung, Rate-Limiter, Audit ohne sensible Werte). Der Live-Betrieb gegen Discord ist nicht automatisiert getestet.
