# QwickDesk – Roadmap

Stand: 19.12.2026 · Live: https://qwickdesk.de

## ✅ Erledigt
- Mehr-Server-Betrieb: jeder Discord-Server hat eigene Daten
- Anmeldung und Registrierung über Discord, Seite „Meine Server“ mit Einladen und Verwalten
- Eigene Domain qwickdesk.de; die alte Adresse leitet dorthin weiter, Maavim bleibt getrennt
- Statusseite mit Diensten und Störungen, verlinkt auf der Startseite
- Team-Verwaltung „Alle Server“: Bereiche pro Server freischalten (Team-Anmeldung)
- Alle Apps (Windows, Android, macOS, Linux) sind vorerst als „In Arbeit“ markiert
- Linkvorschau mit QwickDesk-Banner

## 🔜 Als Nächstes
### Windows-App und Microsoft Store
- [x] Desktop-App gebaut (Electron), im Moment als „In Arbeit“ gesperrt
- [ ] Installer neu bauen, der direkt auf qwickdesk.de zeigt
- [ ] Windows-App fertig testen und wieder freigeben (Download auf qwickdesk.de)
- [x] Store-Paket (MSIX) baubar: `apps/desktop` → `npm run dist:store`
- [x] Kachel- und Store-Bilder, Autostart über Windows
- [x] Texte für die Store-Seite: `Werbung/QwickDesk/microsoft-store/store-eintrag.md`
- [ ] Partner-Center-Konto anlegen und den Namen „QwickDesk“ reservieren
- [ ] Werte aus „Produktidentität“ in `apps/desktop/store.config.json` eintragen und das echte Paket bauen
- [ ] Screenshots für die Store-Seite (mind. 1366×768)
- [ ] Altersfreigabe (IARC-Fragebogen) ausfüllen
- [ ] Paket hochladen und einreichen

### Rechtliches (Pflicht für Store und Veröffentlichung)
- [ ] Seiten `/impressum` und `/datenschutz` auf qwickdesk.de (braucht Name bzw. Firma und Anschrift)
- [ ] Links dazu auf Startseite, Anmeldung und in der App

### E-Mail info@qwickdesk.de (Plesk bei Neroserv)
- [ ] **Vor dem 20.03.2027:** Let's-Encrypt-Zertifikat für `mail.qwickdesk.de` erneuern. Die Prüfung läuft über DNS (TXT `_acme-challenge.mail` bei ForgeHost), deshalb verlängert Plesk es wahrscheinlich nicht selbst. Ablauf: Plesk → qwickdesk.de → SSL/TLS-Zertifikate → Erneut ausstellen → neuen TXT-Wert bei ForgeHost eintragen → „Zone speichern“ → in Plesk „Weiter“.
- [ ] DKIM einrichten: öffentlichen Schlüssel beim Neroserv-Support anfragen, als TXT `default._domainkey` bei ForgeHost eintragen, danach DKIM in Plesk wieder einschalten.

## 🧩 Später
- [ ] „Eigener Bot“ (eigener Name und Logo pro Server) fertigstellen; im Moment nur nach Freischaltung durch das Team
- [ ] Android-App
- [ ] macOS-App
- [ ] Linux-App
- [ ] Größere Einbettungen im neuen Discord-Layout (Components V2), zurückgestellt
- [ ] Bot öffentlich machen (Discord-Verifizierung ab 100 Servern)
