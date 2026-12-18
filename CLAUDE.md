# Masterbot – Projektanleitung

Arbeitsname **Master Bot**: Team-Dashboard (Next.js 16) + Discord-Bot (discord.js 14) + Musik-Bot + Worker, MariaDB über Prisma 7.
Herkunft: Code von NEXORA (Maavim Modding Team). **Alles Wissen zum Projekt steht in [docs/WISSEN.md](docs/WISSEN.md) – zuerst lesen.**

@AGENTS.md

## Repository

- GitHub: `EDSkripts/Master-Bot` (privat), Branch `main`.
- Dieses Projekt ist **unabhängig** vom Maavim-Live-System. Push hierher deployt nichts.
  Nichts von hier in das Maavim-Repo oder auf den Maavim-Server bringen, außer der Betreiber sagt es ausdrücklich.

## Regeln

- Immer auf **Deutsch** antworten, Code-Kommentare und Commit-Nachrichten ebenfalls Deutsch.
- Erst lokal bauen und testen, Screenshots zeigen, auf Freigabe warten – dann committen/pushen.
- Keine Passwörter, Tokens, Webhook-URLs oder Schlüssel in Code, Commits, Doku oder Chat. Sie gehören nur in `.env` (gitignored).
  Bot-Tokens trägt der Betreiber selbst im Dashboard ein.
- Nur selbst geänderte Dateien committen, mit expliziten Pfaden.
- Nichts als „funktioniert“ melden, was nicht getestet wurde; Discord-Seite getrennt erwähnen.

## Befehle

```bash
npm install
npm run db:local                               # lokale MariaDB, Port 33069 (eigenes Terminal)
npx prisma migrate deploy && npm run db:seed   # Tabellen + Owner-Konto aus .env (SEED_OWNER_*)
npm run dev                                    # Dashboard
npm run typecheck && npm run lint && npm test && npm run build
```

Migrationen von Hand schreiben (`prisma/migrations/<zeit>_<name>/migration.sql`), lokal anwenden mit
`npx prisma db execute --file …` und `npx prisma migrate resolve --applied <name>`.
