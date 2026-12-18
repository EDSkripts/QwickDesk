# Mehr-Server-Betrieb (Master Bot)

Ein Dashboard, beliebig viele Discord-Server – und die Daten der Server vermischen sich nie.

## Prinzip: eine Datenbank pro Server

| Datenbank | Inhalt |
|---|---|
| Hauptdatenbank (`DATABASE_URL`) | Konten, Sitzungen, Server-Liste (`Guild`), Server-Zugriff pro Nutzer (`UserGuild`), eigene Bots (`CustomBot`) – und alle Daten des Hauptservers |
| `mb_<Server-ID>` | alle Daten eines Servers: Tickets, Module, Bewerbungen, Kalender, Aufgaben, Chat, Logs … (gleiches Schema) |

`db` in `src/lib/server/db.ts` ist eine **Weiche**: Sie wählt pro Anfrage die richtige Datenbank.

- Dashboard: Der gewählte Server steht im Cookie `mb_server`. `getCurrentUser()` prüft, ob die Person den Server laut
  Discord verwalten darf (`UserGuild.canManage`) und ob seine Datenbank bereit ist. Erst dann zeigt `db` auf `mb_<id>`.
- Ist ein Server gewählt, aber (noch) nicht geprüft, wartet jeder Datenzugriff auf die Prüfung – schlägt sie fehl,
  wird **abgebrochen** statt auf die Hauptdatenbank auszuweichen.
- Bot/Worker eines Servers laufen mit `TENANT_GUILD=<id>` → `db` zeigt fest auf dessen Datenbank.
- Skripte: `withTenant(id, () => …)`.
- Öffentliche Seiten/Schnittstellen (`/bewerben`, `/api/public/*`, Anmeldung) nutzen immer die Hauptdatenbank.

Im Server wird das Konto gespiegelt (gleiche ID, Rolle „Owner“), damit Zuweisungen, Autor:innen usw. funktionieren.

## Ablauf

1. Anmeldung mit Discord (Scopes `identify guilds`) → verwaltbare Server werden gespeichert.
   Neue Konten automatisch nur mit `DISCORD_SIGNUP_ENABLED=true`.
2. „Meine Server“ → Master Bot einladen **oder** eigenen Bot hinterlegen (Token, Name, Logo).
3. „Verwalten“ → Datenbank wird angefordert; der **Server-Dienst** (`npm run tenants`) legt sie an
   (`CREATE DATABASE`, `prisma migrate deploy`, Grunddaten) – dauert einige Sekunden.
4. Der Server-Dienst startet pro Server einen Bot- und einen Worker-Prozess:
   eigener Bot → dessen Token, sonst Master-Bot-Token. Abstürze → Neustart mit wachsender Pause.
5. Beim Start zieht der Server-Dienst die Migrationen aller Server-Datenbanken nach (wichtig nach Updates).

## Bot-Prozesse und gemeinsamer Token

Jeder Prozess verarbeitet nur Ereignisse **seines** Servers (Filter in `bot/index.ts`). Mehrere Prozesse mit dem
Master-Bot-Token sind damit möglich. Grenzen: Discord erlaubt 1.000 Anmeldungen pro Tag und Token; jeder Prozess
erhält alle Ereignisse aller Server. Für viele Server (ab ca. 50–100) sollte der Master Bot auf einen geteilten
Prozess mit Sharding umgestellt werden. Fortschritts-Reports (`DISCORD_WEBHOOK_URL`) sind in Server-Prozessen aus.

## Voraussetzungen auf dem Server

- Der Datenbank-Benutzer braucht Rechte zum Anlegen der Server-Datenbanken, z. B.:
  `GRANT ALL PRIVILEGES ON \`mb\_%\`.* TO 'nexora'@'%';`
- Dienst `tenants` in `docker-compose.yml` starten.
- `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` / `DISCORD_OAUTH_ENABLED=true` für die Discord-Anmeldung;
  Redirect `<APP_URL>/api/auth/discord/callback` im Developer Portal eintragen.

## Noch offen

- Bewerbungsseite pro Server (öffentliche Seiten nutzen derzeit nur den Hauptserver)
- Musik-Bot pro Server
- Team-Rollen pro Server (derzeit ist jede verwaltende Person dort Owner)
- Profil-Änderungen im Server-Modus wirken auf das gespiegelte Konto, nicht auf das Hauptkonto
