# Apps: Android, iPhone/iPad, Windows, macOS, Linux

Das Team-Dashboard gibt es zusätzlich zum Browser als App. Alle Apps nutzen **denselben Server, dieselbe Datenbank, dieselbe Anmeldung und dieselben Rechte** – Änderungen erscheinen auf allen Geräten in Echtzeit. Alle Installationsdateien stehen im Dashboard unter **System → Apps & Downloads** (`/downloads`) bereit.

## Technologie-Entscheidung

| Baustein | Technik | Warum |
|---|---|---|
| Gemeinsame Codebasis | **das bestehende Next.js-Dashboard** | Eine Oberfläche für alle Plattformen. Kein zweiter Code, der veralten kann; jede neue Dashboard-Funktion ist sofort in allen Apps verfügbar – ohne App-Update. Design und Aufbau bleiben unverändert. |
| Backend / Datenquelle | **bestehender Next.js-Server + MariaDB** (einzige Quelle der Wahrheit, ADR-001) | Es gibt bereits ein Backend mit Sessions, RBAC, Audit-Log und Discord-Sync. Eine zweite Datenbank (z. B. Firebase) würde Doppelpflege und Sync-Konflikte erzeugen. |
| Echtzeit | **Server-Sent Events** `/api/live` + Polling-Fallback | Ein gemeinsamer DB-Takt (2 s) pro Serverprozess erkennt Änderungen aus Web, Apps **und Bot/Worker**. Übertragen wird nur eine Versionskennung, keine Inhalte – der Client lädt die Seite mit seinen eigenen Rechten neu. Läuft auch hinter Plesk/Passenger (kein WebSocket nötig). |
| Offline | **Next.js `experimental.useOffline`** + Service Worker | Navigationen und Server Actions warten bei Verbindungsabbruch und werden automatisch gesendet, sobald das Netz zurück ist. Ein Banner zeigt den Status. |
| iPhone/iPad, PWA | **Web-App-Manifest + Service Worker** | Installation über Safari „Zum Home-Bildschirm“ – ohne App Store, Apple-Konto oder Mac. |
| Android & iOS nativ | **Capacitor 9** (`apps/mobile`) | Eine Konfiguration für beide Plattformen; native Hülle mit Splash, Symbol, Datei-Downloads und Offline-Seite. |
| Desktop | **Electron 45** (`apps/desktop`) | Windows-, macOS- und Linux-Installer aus einem Projekt; baut auf Windows ohne zusätzliche Compiler (Tauri bräuchte Rust + Visual Studio Build Tools). |

### Echtzeit-Ablauf

```
Gerät A ──(Server Action)──► Next.js ──► MariaDB ◄── Discord-Bot / Worker
                                            │
                  /api/live (1 DB-Takt alle 2 s, geteilt) ─► Versionswechsel
                                            │
Gerät B, C … ◄──── SSE „version“ ───────────┘  → router.refresh() (eigene Rechte)
```

Fallback-Kette: SSE → Polling alle 5 s (`/api/live?once=1`) → Neuladen bei Tab-Wechsel/Wiederverbindung → Sicherheits-Takt 60 s.

## Projektstruktur

```
apps/
  app.config.json        gemeinsame Konfiguration (Server-URL, App-ID, Name, Version)
  resources/             Symbole/Splash (erzeugt: node scripts/app-icons.mjs)
  desktop/               Electron: main.cjs, preload.cjs, offline.html
  mobile/                Capacitor: capacitor.config.ts, prepare.mjs, android/, ios/
src/app/api/live/        Echtzeit-Endpunkt (SSE)
src/app/api/app-downloads/  Download (GET) und Upload in Teilen (POST)
src/app/(app)/downloads/ Seite „Apps & Downloads“
src/app/manifest.ts      PWA-Manifest · public/sw.js · public/offline.html
.github/workflows/apps.yml  Builds für alle Plattformen
```

Die Server-Adresse steht nur in `apps/app.config.json` (`appUrl`). Für Tests gegen einen anderen Server: Umgebungsvariable `NEXORA_APP_URL` beim Bauen setzen.

## Voraussetzungen

| Ziel | Benötigt |
|---|---|
| Web/PWA | nichts Zusätzliches – kommt mit dem normalen Deployment |
| Windows-App | Node.js 24 (Windows) |
| Android-App | Node.js 24, **JDK 21** (`winget install Microsoft.OpenJDK.21 --source winget`), **Android SDK** (Command-line Tools; Plattform 37, Build-Tools 37) |
| macOS-App, iOS-App | ein Mac mit Xcode – oder GitHub Actions (`apps.yml`, macOS-Runner) |

Lokal eingerichtet (Stand 13.12.2026): JDK 21 unter `C:\Program Files\Microsoft\jdk-21.0.13.103-hotspot`, Android SDK unter `C:\Users\warko\Android\Sdk`.

> **Norton Web/Mail Shield** prüft auf diesem PC verschlüsselte Verbindungen mit einem eigenen Stammzertifikat. Java kennt es nicht; Gradle deshalb mit dem Windows-Zertifikatsspeicher starten:
> `$env:JAVA_TOOL_OPTIONS="-Djavax.net.ssl.trustStoreType=Windows-ROOT"` (PowerShell) – die TLS-Prüfung bleibt dabei aktiv.

## Bauen

```powershell
# Symbole aus public/brand/qwickdesk-zeichen.png erzeugen (nur nach Logo-Änderung)
node scripts/app-icons.mjs
```

**Windows** → `apps/desktop/dist/Maavim-Team-<version>-win.exe`

```powershell
cd apps/desktop; npm install; npm run dist:win
```

**Android** → `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`

```powershell
cd apps/mobile; npm install; npm run assets; npm run android:apk
```

**macOS / Linux / iOS / alle zusammen:** GitHub → *Actions* → **Apps bauen** → *Run workflow* (oder Tag `apps-v1.0.0` pushen). Die fertigen Dateien liegen danach als Artefakte am Workflow-Lauf. Lokal auf einem Mac: `cd apps/desktop && npm run dist:mac` bzw. `cd apps/mobile && npx cap sync ios && npx cap open ios`.

### Android-Signatur

Release-APKs werden mit einem eigenen Schlüssel signiert. Er liegt **außerhalb des Repositorys** unter `C:\Users\warko\.nexora-signing\` (`maavim-release.jks` + `keystore.properties` mit dem Passwort). `apps/mobile/android/keystore.properties` ist eine Kopie davon und gitignored.

- **Den Schlüssel sichern** (z. B. Passwort-Manager + Backup). Ohne ihn lassen sich installierte Apps nicht mehr aktualisieren.
- Für GitHub Actions: Secrets `ANDROID_KEYSTORE_BASE64` (`[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\Users\warko\.nexora-signing\maavim-release.jks"))`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`maavim`), `ANDROID_KEY_PASSWORD`.

## Im Dashboard veröffentlichen

1. Dashboard → **System → Apps & Downloads** (Recht *Einstellungen bearbeiten*).
2. Bei der Plattform die **Version** eintragen (z. B. `1.0.0`) und die Datei wählen (`.apk`, `.exe`, `.dmg`, `.AppImage`).
3. Der Upload läuft in 8-MB-Teilen (umgeht Body-Limits von Proxy/Plesk), der Server prüft Dateityp am Inhalt, bildet die SHA-256-Prüfsumme und ersetzt die vorherige Version. Das Ereignis landet im Audit-Log und im Report.

Dateien liegen außerhalb von `httpdocs` (Standard: neben `UPLOAD_DIR` in `app-downloads/`, überstehen Deployments) und werden nur an angemeldete Benutzer ausgeliefert. Optional: `APP_DOWNLOAD_DIR`, `MAX_APP_UPLOAD_MB` (Standard 400).

**iPhone/iPad** brauchen keine Datei: Die Seite zeigt die Installation über Safari „Zum Home-Bildschirm“. Eine iOS-App im App Store/TestFlight erfordert ein Apple-Developer-Konto (99 €/Jahr) – siehe unten.

## Benachrichtigungen: Ton & Push

**Aktualisierung:** Alle Apps und der Browser gleichen sich in Echtzeit ab (Server-Sent Events, ~1–3 s) und fragen zusätzlich **alle 30 Sekunden** nach – auch wenn das Fenster minimiert oder im Hintergrund ist (Desktop-App: `backgroundThrottling: false`).

**Ton:** Bei jeder neuen Benachrichtigung spielt das Gerät einen kurzen Gong (Web Audio, keine Audiodatei). Pro Gerät abschaltbar unter *Benachrichtigungen → Auf diesem Gerät → Ton*.

| Gerät | App geöffnet / im Vordergrund | Fenster im Hintergrund / minimiert | App geschlossen |
|---|---|---|---|
| **Desktop-App (EXE/DMG)** | Ton + Hinweis im Dashboard | Ton + Windows-/macOS-Mitteilung, Taskleiste blinkt | läuft im **Infobereich (Tray)** weiter → Ton + Mitteilung. Ganz beenden: Tray-Symbol → *Beenden*. Optional *Beim Anmelden starten*. |
| **Android-App (APK)** | Ton + Hinweis | Ton + Android-Mitteilung | **Push über Firebase** – nur wenn `google-services.json` eingebunden ist (siehe unten) |
| **iPhone/iPad** (Home-Bildschirm) | Ton + Hinweis | Push | **Web-Push** (ab iOS 16.4), nach *Push* einschalten |
| **Browser / installierte Web-App** | Ton + Hinweis | Mitteilung | **Web-Push**, solange der Browser läuft |

Einschalten: Dashboard → **Benachrichtigungen** → Karte *Auf diesem Gerät* → **Push** an → Erlaubnis bestätigen → **Test**.

**Technik:** Benachrichtigungen werden wie bisher in der Tabelle `Notification` angelegt (Web-Aktionen und Discord-Bot). Ein Push-Takt im Webserver (`src/instrumentation.ts` → `push-dispatcher.ts`, alle 4 s) beansprucht neue Einträge atomar und versendet sie an alle Geräte des Empfängers (`PushSubscription`). Ungültige Abos (404/410) werden automatisch entfernt; Einträge älter als 15 Minuten werden nicht mehr nachträglich gepusht. Der Inhalt eines Push enthält nur Titel, Kurztext und Link und ist Ende-zu-Ende verschlüsselt (Web-Push, aes128gcm).

**Schlüssel:** Die VAPID-Schlüssel für Web-Push erzeugt der Server beim ersten Bedarf selbst und speichert sie in `Setting` (privater Schlüssel AES-256-GCM-verschlüsselt mit `APP_ENCRYPTION_KEY`). Alternativ fest vorgeben: `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`.

### Android-Push bei geschlossener App (Firebase, einmalig)

1. In der [Firebase-Konsole](https://console.firebase.google.com) ein Projekt anlegen (kostenlos) → *Android-App hinzufügen* mit Paketname `de.maavimmoddingteam.dashboard`.
2. `google-services.json` herunterladen → nach `apps/mobile/android/app/google-services.json` legen (nicht ins Git – steht in `.gitignore`).
3. *Projekteinstellungen → Dienstkonten → Neuen privaten Schlüssel generieren* → JSON-Datei auf dem Server ablegen und in der `.env` setzen: `FIREBASE_SERVICE_ACCOUNT=/pfad/zur/datei.json` (alternativ den JSON-Inhalt Base64-kodiert).
4. APK neu bauen (`npm run android:apk` in `apps/mobile`) und im Dashboard hochladen. Die neue App meldet sich mit „NexoraFCM“ und registriert sich beim Einschalten von *Push* automatisch.

Ohne diese Schritte funktioniert in der Android-App alles außer Push bei **komplett geschlossener** App.

### iOS-App (nativ, optional)

Für eine native iOS-App mit Push werden ein Apple-Developer-Konto, ein APNs-Schlüssel und die Push-Capability in Xcode benötigt. Bis dahin: iPhone/iPad nutzen die Web-App vom Home-Bildschirm – mit Web-Push.

## Testen

```powershell
npm run typecheck; npm run lint; npm test
npx tsx scripts/apps-e2e.mts http://localhost:3000   # lokale E2E-Prüfung (Dev-Server + DB müssen laufen)
npx tsx scripts/notify-e2e.mts http://localhost:3000 # Ton, Mitteilungen, Push, Desktop-App (Tray)
```

Die E2E-Prüfung meldet sich in zwei getrennten Browsern an („Handy“ und „Desktop“), lädt eine Test-APK in zwei Teilen hoch, prüft, dass das zweite Gerät die neue Version **ohne Neuladen** sieht, vergleicht die Prüfsumme des Downloads, testet die Ablehnung falscher Dateien und räumt wieder auf.

Manuell:
- **Offline:** App öffnen → WLAN/Flugmodus aus → Banner „Offline“ erscheint → z. B. Aufgabe verschieben → Netz an → Aktion wird gesendet, andere Geräte aktualisieren sich.
- **Echtzeit:** Gleiche Seite im Browser und in der App öffnen, auf einem Gerät ändern → das andere aktualisiert sich nach ~1–3 s.
- **Windows-App ohne Installation:** `cd apps/desktop; npm start`.
- **Android-Gerät:** USB-Debugging an, `C:\Users\warko\Android\Sdk\platform-tools\adb.exe install -r app-release.apk`.

## Veröffentlichen in den Stores (optional)

| Store | Schritte |
|---|---|
| Google Play | Play-Console-Konto (einmalig 25 $). `cd apps/mobile/android; .\gradlew bundleRelease` → `.aab` hochladen. Hinweis: Google verlangt für reine Web-Hüllen „App-ähnlichen Mehrwert“; als Sideload-APK über das Dashboard gibt es diese Einschränkung nicht. |
| Apple App Store / TestFlight | Apple-Developer-Konto, auf einem Mac `npx cap open ios` → Signing-Team wählen → *Product → Archive* → *Distribute*. In CI: Zertifikat + Provisioning-Profil als Secrets, `xcodebuild archive`/`-exportArchive`. |
| Microsoft Store / Code-Signatur | Ohne Zertifikat zeigt Windows SmartScreen beim ersten Start eine Warnung. Ein Code-Signing-Zertifikat (z. B. Azure Trusted Signing) in `electron-builder` hinterlegen (`CSC_LINK`/`CSC_KEY_PASSWORD`). |
| macOS-Notarisierung | Apple-Developer-ID + `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` als Secrets; `electron-builder` notarisiert dann automatisch. Ohne: erster Start per Rechtsklick → „Öffnen“. |

## Sicherheit & Datenschutz

- Nur HTTPS zur eigenen Domain (`usesCleartextTraffic=false`, `allowMixedContent=false`); fremde Links öffnen den Systembrowser. In der App erlaubt sind nur die eigene Domain und `discord.com` (Login mit Discord).
- Anmeldung über das bestehende HttpOnly-Session-Cookie (argon2id, serverseitige Sessions, einzeln widerrufbar) – Apps speichern keine Passwörter oder Tokens selbst.
- Electron: `contextIsolation`, `sandbox`, kein `nodeIntegration`, keine Webviews, Berechtigungsanfragen außer Benachrichtigungen/Zwischenablage abgelehnt, eigene dauerhafte Sitzung.
- Android: `allowBackup=false` (Cookies landen nicht in Cloud-Backups), WebView-Debugging aus, Download-Cookies nur für die eigene Domain.
- Service Worker cacht **keine** personenbezogenen Seiten oder API-Antworten – nur Build-Dateien, Symbole und die Offline-Seite.
- `/api/live` überträgt nur Zeitstempel und ist nur angemeldet erreichbar. Downloads nur angemeldet; Upload nur mit Recht *Einstellungen bearbeiten*, Herkunftsprüfung (CSRF), Rate-Limit, Inhaltsprüfung, SHA-256.

## Grenzen

- **Offline-Bearbeitung** gilt für die geöffnete App: wartende Aktionen gehen verloren, wenn die App vor der Wiederverbindung geschlossen wird. Seiten, die offline erstmals aufgerufen werden, zeigen die Offline-Seite (bewusst kein Zwischenspeichern personenbezogener Daten).
- **Android-Push bei komplett geschlossener App** braucht das Firebase-Projekt (siehe oben). Ohne Firebase: Ton + Mitteilung, solange die App geöffnet oder im Hintergrund aktiv ist.
- **iPhone/iPad:** Push nur über die Web-App vom Home-Bildschirm (iOS 16.4+), nicht in Safari-Tabs.
- Für macOS- und iOS-Builds ist ein Mac oder GitHub Actions nötig; dieser Windows-PC kann sie nicht erzeugen.
