# SquadSpot — Release-Checkliste

Diese Checkliste führt von einem frischen Firebase-Projekt zu einer veröffentlichungsfähigen Android- und iOS-Version. Punkte mit **[manuell]** lassen sich nicht durch Repository-Code erledigen, weil sie Konten, Schlüssel oder Store-Konsolen betreffen.

## 1. Firebase-Projekt (Produktion)

- [ ] Eigenes Produktionsprojekt getrennt von Test-/Debug-Projekten anlegen.
- [ ] Firestore-Region dauerhaft wählen (z. B. `europe-west3`); Wechsel danach ist nicht möglich.
- [ ] Authentication → Sign-in method → **E-Mail/Passwort** aktivieren; „Email enumeration protection“ einschalten.
- [ ] Firestore Database im Produktionsmodus anlegen.
- [ ] Rules und Indexe deployen: `npx firebase deploy --only firestore:rules,firestore:indexes --project <PROD_ID>` (aus `shared/firestore`).
- [ ] **TTL-Policy** aktivieren: `gcloud firestore fields ttls update expiresAt --collection-group=locations --enable-ttl --project=<PROD_ID>` und im Firestore-UI prüfen, dass sie aktiv ist.
- [ ] Firestore-Backups bzw. Point-in-Time-Recovery gemäß Budget planen.
- [ ] Budget-Alarme und Nutzungsalarme (Firestore-Lesevorgänge, Funktionen) in Google Cloud einrichten.
- [ ] **[manuell]** Firebase App Check für Android (Play Integrity) und iOS (DeviceCheck/App Attest) aktivieren und in den Clients ergänzen, bevor die Regeln „enforced“ werden. Ohne App Check bleibt die Invite-Code-Ratenbegrenzung offen.
- [ ] API-Keys einschränken: Android-Key auf Paket `de.ariendev.squadspot` + SHA-1 von Debug/Upload/Release; iOS-Key auf Bundle ID `de.ariendev.squadspot`.
- [ ] Auth-Kontoschutz prüfen (Passwortrichtlinie, E-Mail-Verifizierung bei Bedarf). Die App verlangt aktuell keine E-Mail-Verifizierung vor der ersten Squad-Aktion; bewusst entscheiden und dokumentieren.
- [ ] Regeln im Emulator erneut laufen lassen: `npx firebase emulators:exec --config firebase.json --project demo-squadspot --only firestore "npm test"`.

## 2. Push-Versand (FCM)

- [ ] **[manuell]** APNs Authentication Key (.p8) im Apple Developer Portal erstellen und in Firebase → Cloud Messaging → Apple App Configuration hochladen (Key ID, Team ID).
- [ ] **[manuell]** Sender für den FCM-Datenvertrag deployen (Cloud Function oder eigener Admin-Dienst) und `squad_member_joined`, `squad_location_stale`, `squad_invite` gemäß `shared/firestore/SCHEMA.md` senden. Keine Koordinaten in Payloads.
- [ ] Tokens werden beim Abmelden entfernt, max. 10 pro Nutzer; Verhalten bei ungültigen Tokens (Cleanup) im Sender vorsehen.
- [ ] Auf Android 13+ Benachrichtigungs-Erlaubnis im Onboarding geprüft; auf iOS den System-Dialog nicht beim Kaltstart ohne Kontext auslösen.

## 3. Android-Release

- [ ] Version in `apps/android/app/build.gradle.kts` erhöhen (`versionCode`, `versionName`).
- [ ] **[manuell]** Upload-Key/Keystore erzeugen (`keytool -genkeypair ...`), `signingConfigs` lokal in Gradle ergänzen oder über Umgebungsvariablen/CI-Secrets einspeisen; Keystore nie einchecken. Play App Signing aktivieren.
- [ ] Release-`google-services.json` des Produktionsprojekts einsetzen (nicht im Repository).
- [ ] Maps-API-Key für Release-SHA-1 in der Cloud Console freigeben und `MAPS_API_KEY` beim Release-Build setzen.
- [ ] `./gradlew testDebugUnitTest` (8 Tests) grün.
- [ ] `./gradlew assembleDebug` grün; `./gradlew bundleRelease` mit eigenem Signing erzeugen und mit `bundletool`/`apksigner` prüfen.
- [ ] ProGuard/R8: Release-Build auf Firebase-/Firestore-/Glance-Fehler testen (Mapping-Datei archivieren).
- [ ] `android:allowBackup="false"` beibehalten; Data-Extraction-Rules prüfen.
- [ ] Widget-Provider (`squadspot_widget_info.xml`) und Deep-Link-Intent-Filter im Release-Manifest (`aapt2 dump xmltree`) gegenprüfen.
- [ ] Play Console: Data-Safety-Formular gemäß `docs/PRIVACY_AND_PERMISSIONS.md`, Berechtigungserklärungen für `ACCESS_BACKGROUND_LOCATION` (Video-/Textnachweis für die zentrale Funktion „Live-Standort-Teilen“) und `FOREGROUND_SERVICE_LOCATION` hinterlegen.
- [ ] Interne Testspur (Internal Testing) mit mindestens zwei Geräten (eines Samsung) und zwei Konten durchlaufen.

## 4. iOS-Release

- [ ] Version in `apps/ios/project.yml` erhöhen (`MARKETING_VERSION`, `CURRENT_PROJECT_VERSION`), danach `xcodegen generate`.
- [ ] **[manuell]** Im Apple Developer Portal App ID `de.ariendev.squadspot` (mit Push Notifications, App Groups) und `de.ariendev.squadspot.widget` (App Groups) anlegen; App Group `group.de.ariendev.squadspot` für beide aktivieren.
- [ ] **[manuell]** Distribution-Profile/Team in Xcode wählen; `aps-environment` für Release auf `production` umstellen (in der Regel über das Provisioning-Profil, lokal prüfen).
- [ ] Echte `GoogleService-Info.plist` des Produktionsprojekts einsetzen.
- [ ] App-Icon-Set (1024-px-Icon und Varianten) in einen Asset-Katalog `Assets.xcassets` im Target `SquadSpot` aufnehmen und `ASSETCATALOG_COMPILER_APPICON_NAME` in `project.yml` setzen; das Repository enthält noch keinen Binär-Asset-Katalog.
- [ ] Build und Tests in Xcode auf Simulator und Gerät; CI-Workflow `ios-ci.yml` grün (Build ohne Signing auf `macos-latest`).
- [ ] Info.plist-Keys prüfen: `NSLocationWhenInUseUsageDescription`, `NSLocationAlwaysAndWhenInUseUsageDescription`, `UIBackgroundModes` (`location`, `remote-notification`), URL-Scheme `squadspot`.
- [ ] `PrivacyInfo.xcprivacy` mit tatsächlich genutzten Required-Reason-APIs abgleichen (UserDefaults, Dateisystem, Systembootzeit). Bei neuen APIs ergänzen.
- [ ] Datenschutz-Nutrition-Labels in App Store Connect gemäß `docs/PRIVACY_AND_PERMISSIONS.md`; App Privacy „Tracking: nein“.
- [ ] App-Review-Hinweis: Hintergrundstandort wird nur bei aktivem Teilen und vorhandenem Squad genutzt; Demo-Konto mit zwei Accounts/Squads im Review-Notizfeld beschreiben.
- [ ] TestFlight-Test mit zwei Geräten (Widget Small/Medium/Lock Screen, Deep Link, Pause, Timer, Konto löschen).

## 5. Store-Unterlagen und Recht

- [ ] **[manuell]** Datenschutzerklärung mit erreichbarer Kontaktadresse veröffentlichen (URL in beiden Stores).
- [ ] **[manuell]** Nutzungsbedingungen/Community-Regeln prüfen (Standortteilen unter Freunden, Missbrauchsmeldung).
- [ ] App-Titel, Untertitel, Beschreibung, Keywords, Screenshots (Deutsch, ggf. Englisch) und Altersfreigabe festlegen.
- [ ] Namens-/Markenrechte für „SquadSpot“ klären; Bundle IDs und App-Name sind konsistent.
- [ ] Support-/Kontakt-E-Mail und Support-URL einrichten.

## 6. QA-Matrix vor der Freigabe

### Funktionale Fälle (mit mindestens zwei Konten und zwei Geräten)

- [ ] Registrierung, Anmeldung, Abmeldung, Passwort-Reset; deutsche Fehlermeldungen bei falschen Zugangsdaten/Offline.
- [ ] Squad erstellen → Code erscheint (6 Zeichen, uppercase) → zweites Konto tritt bei → beide sehen einander.
- [ ] Falscher/kleingeschriebener Code, eigener Code erneut, doppelter Beitritt, 31. Squad, 51. Mitglied: saubere Fehlermeldung.
- [ ] Squad verlassen als Mitglied (andere sehen die Person nicht mehr); als Owner mit verbleibendem Mitglied (Owner wechselt, Text stimmt); als letztes Mitglied (Squad wird gelöscht).
- [ ] **Pause:** Ein-Tap-Stopp → innerhalb von Sekunden kein Standort mehr für andere, Status „Pausiert“; Fortsetzen → neuer Fix erscheint.
- [ ] **Timer:** 1 h/4 h/bis morgen → Status pausiert bis Ablauf; App im Hintergrund/Vordergrund; nach Ablauf teilt der Client automatisch wieder (Test mit kurzer Timer-Spanne oder Uhrzeitnahe). Nach iOS-Neustart: Timer-Status bleibt serverseitig, Client stößt beim nächsten Start erneut an.
- [ ] **Präzision:** Wechsel auf „Grob“ → Koordinaten im Firestore-Dokument auf zwei Nachkommastellen gerundet; Wechsel zurück auf „Präzise“.
- [ ] **Kein Squad:** Nach Verlassen des letzten Squads stoppt Tracking, `locations/{uid}` wird gelöscht, kein Widget-Pin.
- [ ] **Aktualität:** < 2 Min. Puls-Ring; 2–5 Min. live ohne Puls; > 5 Min. „alt“; > 24 h unsichtbar/durch TTL gelöscht.
- [ ] **Distanz/Akku:** Plausible Werte für zwei Geräte; pausierte Mitglieder ohne Distanz; „Du“-Markierung für das eigene Konto.
- [ ] **Konto löschen:** falsches Passwort (Fehler, Konto bleibt), richtiges Passwort (Konto, Profil, Standort, Squads bereinigt, Abmeldung); danach erneute Anmeldung schlägt fehl.
- [ ] **Berechtigungen:** Verweigern und später in Einstellungen erteilen; „Beim Verwenden“ ohne „Immer“; App-Neustart; Android 13+ Benachrichtigungen aus.
- [ ] **Reboot/Geräteneustart:** Android-Service/Widget-Background-Refresh, iOS Significant-Change-Monitoring.

### Widgets und Deep Links

- [ ] Android: Widget platzieren, 4 Mitglieder sichtbar, Refresh (↻) lädt neu, Tipp öffnet den ausgewählten Squad (nicht ein anderes Squad), Verhalten bei 0 Mitgliedern und bei pausierten Mitgliedern.
- [ ] Android: Widget nach App-Neustart, Akku-Optimierung aktiv/deaktiviert und nach 15+ Minuten prüfen.
- [ ] iOS Small/Medium/`accessoryRectangular`: Snapshot vom ausgewählten Squad, 0 Mitglieder, > 4 Mitglieder (max. 4), Pause/Alt-Darstellung.
- [ ] iOS: `squadspot://squad/{squadId}` bei kalter App (vor Login), bei warmer App und aus dem Widget; Squad wird nach dem Laden ausgewählt.
- [ ] iOS: Widget auf Sperrbildschirm hinzufügen; Timeline-Refresh nach Upload/Einstellungsänderung/Push.

### Sicherheit (Rules)

- [ ] Emulator-Suite (`npm test`) grün: 20 Fälle.
- [ ] Manuell mit zwei echten Konten: fremdes Profil ohne gemeinsamen Squad lesen/schreiben (muss scheitern), Squad-Liste abfragen (muss scheitern), fremde `activeSquadIds` erweitern (muss scheitern), Standort mit falscher Präzision/Squad-Liste schreiben (muss scheitern), pausiertes Standort-Dokument lesen (muss scheitern).
- [ ] `firebase emulators:exec` lokal und CI-Workflow grün.

### Qualität und Darstellung

- [ ] Heller und dunkler Modus auf beiden Plattformen (Token-Werte, Kontraste, Live-Akzent nur für aktive Status).
- [ ] Dynamic-Type-/Schriftgrößen (iOS Größere Schrift, Android Schriftgröße), kleine Displays (iPhone SE/Android 360 dp), große Displays/Tablet (Telefon-Layout bleibt nutzbar).
- [ ] Karte im hellen und dunklen Modus, Bottom-Sheet/Members-Sheet kollabieren/expandieren, Karte bleibt bei kollabiertem Sheet bedienbar.
- [ ] Tastatur verdeckt keine Buttons (Auth, Squads).
- [ ] Ladezustände und Doppel-Tap-Schutz bei allen Netzaktionen; Offline-Verhalten mit klaren Meldungen.
- [ ] Akkuverbrauch über 1 Stunde Bewegung/Stillstand messen; Intervalle und Stillstands-Timeout (2 Min. / 5 Min.) plausibilisieren.
- [ ] Crash-freier Lauf in Firebase Crashlytics (falls ergänzt) bzw. Xcode Organizer/Play Vitals während der Testphase.

## 7. Veröffentlichung und danach

- [ ] Android: Internal → Closed Testing → Production mit gestaffeltem Rollout; App-Signing-Key sicher archivieren.
- [ ] iOS: TestFlight → App-Review → manuelle Freigabe; Phased Release aktivieren.
- [ ] Release-Tag im Repository setzen, APK/AAB-Hash und Xcode-Archiv-Version dokumentieren.
- [ ] Nach dem Rollout: Firestore-Fehlerraten, Auth-Fehler, FCM-Zustellung, Absturzraten und negative Bewertungen beobachten.
- [ ] Rollback-Plan: vorherige App-Version in den Stores, Rules-Änderungen rückwärtskompatibel deployen (keine Pflichtfelder ohne Migrationsfenster entfernen).
