# Backup & Wiederherstellung

## Backup erstellen

```bash
npm run backup                          # manuell
docker compose exec web npm run backup  # im Container (mariadb-dump ist im Image enthalten)
```

Ergebnis: `BACKUP_DIR/<Zeitstempel>/database.sql.gz` und `BACKUP_DIR/<Zeitstempel>/uploads/`. Es werden die neuesten `BACKUP_KEEP` (Standard 14) Sicherungen behalten, ältere gelöscht. Erfolg und Fehler werden als System-Ereignis protokolliert (und – falls aktiviert – als Report gemeldet). Bei einem Fehler endet das Skript mit Exit-Code 1.

Benötigt `mariadb-dump` (bzw. `mysqldump`). Ist es nicht im `PATH`, `DB_DUMP_PATH` setzen. Lokal wird `mariadb-dump` aus `.data/mariadb-bin` verwendet. Auf Plesk zusätzlich den **Backup-Manager** von Plesk nutzen (sichert Datenbank und Dateien).

### Automatisieren (Cron auf dem Host)

```cron
30 3 * * * cd /opt/nexora && docker compose exec -T web npm run backup >> /var/log/nexora-backup.log 2>&1
```

Backups zusätzlich **außerhalb** des Servers aufbewahren (z. B. `rsync`/`restic` des Volumes `backups`).

## Wiederherstellen

1. Web, Bot und Worker stoppen:
   ```bash
   docker compose stop web bot worker
   ```
2. Datenbank leeren und Dump einspielen:
   ```bash
   docker compose exec -T db mariadb -u root -p -e "DROP DATABASE nexora; CREATE DATABASE nexora CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
   gunzip -c backups/<Zeitstempel>/database.sql.gz | docker compose exec -T db mariadb -u nexora -p nexora
   ```
   (Bei Docker liegt das Backup im Volume `backups`; z. B. mit `docker compose cp web:/data/backups/<Zeitstempel> ./restore` herausholen.)
3. Uploads zurückkopieren:
   ```bash
   docker compose cp ./restore/uploads/. web:/data/uploads/
   ```
4. Starten – `migrate` bringt das Schema bei Bedarf auf den aktuellen Stand:
   ```bash
   docker compose up -d
   ```

Wichtig: Dieselbe `APP_ENCRYPTION_KEY` verwenden wie beim Backup, sonst kann der im Dashboard gespeicherte Bot-Token nicht entschlüsselt werden (dann neu eintragen).

Wiederherstellung regelmäßig auf einer Testumgebung üben.
