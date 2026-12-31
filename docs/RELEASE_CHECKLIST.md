# SquadSpot — Release-Checkliste

Diese Checkliste führt von einem frischen Firebase-Projekt zu einer veröffentlichungsfähigen Android- und iOS-Version. Punkte mit **[manuell]** lassen sich nicht durch Repository-Code erledigen, weil sie Konten, Schlüssel oder Store-Konsolen betreffen.

## 1. Firebase-Projekt (Produktion)

- [ ] Eigenes Produktionsprojekt getrennt von Test-/Debug-Projekten anlegen.
- [ ] Firestore-Region dauerhaft wählen (z. B. `europe-west3`); Wechsel danach ist nicht möglich.
- [ ] Authentication → Sign-in method → **E-Mail/Passwort** aktivieren; „Email enumeration protection“ einschalten.
- [ ] Firestore Database im Produktionsmodus anlegen.
- [ ] Rules und Indexe deployen: `npx firebase deploy --only firestore:rules,firestore:indexes --project <PROD_ID>` (aus `shared/firestore`).
- [ ] Web-App in Firebase registrieren (**Deine Apps → App hinzufügen → Web**), `apiKey` und `appId` in `apps/web/.env.local` setzen (nicht einchecken), Hosting einmalig aktivieren und deployen: `cd apps/web && npx firebase deploy --only hosting`. Domain (`squadspot-67.web.app` bzw. eigene Domain) unter Authentication → Settings → Authorized domains prüfen; `web-ci.yml` grün (15 Tests + Build).
- [ ] **TTL-Policy** aktivieren: `gcloud firestore fields ttls update expiresAt --collection-group=locations --enable-ttl --project=<PROD_ID>` und im Firestore-UI prüfen, dass sie aktiv ist.
- [ ] Firestore-Backups bzw. Point-in-Time-Recovery gemäß Budget planen.
- [ ] Budget-Alarme und Nutzungsalarme (Firestore-Lesevorgänge, Funktionen) in Google Cloud einrichten.
- [ ] **[manuell]** Firebase App Check für Android (Play Integrity) und iOS (DeviceCheck/App Attest) aktivieren und in den Clients ergänzen, bevor die Regeln „enforced“ werden. Ohne App Check bleibt die Invite-Code-Ratenbegrenzung offen.
- [ ] API-Keys einschränken: Android-Key auf Paket `de.ariendev.squadspot` + SHA-1 von Debug/Upload/Release; iOS-Key auf Bundle ID `de.ariendev.squadspot`.
- [ ] Auth-Kontoschutz prüfen (Passwortrichtlinie, E-Mail-Verifizierung bei Bedarf). Die App verlangt aktuell keine E-Mail-Verifizierung vor der ersten Squad-Aktion; bewusst entscheiden und dokumentieren.
- [ ] Regeln im Emulator erneut laufen lassen: `npx firebase emulators:exec --config firebase.json --project demo-squadspot --only firestore "npm test"`.

## 2. Push-Versand (FCM)

- [ ] **[manuell]** APNs Authentication Key (.p8) im Apple Developer Portal erstellen und in Firebase → Cloud Messaging → Apple App Configuration hochladen (Key ID, Team ID).
- [ ] Cloud Functions deployen: `cd shared/firestore && npx firebase deploy --only functions --project <PROD_ID>`; prüfen, dass `notifySquadMemberJoined`, `cleanupSquadAlertState`, `notifyStaleLocations` und `sendSquadInvite` aktiv sind. Region in `functions/src/index.ts` bzw. über `FUNCTIONS_REGION` mit der Firestore-/Nutzerregion abstimmen.
- [ ] Cloud Scheduler (15-Minuten-Trigger) und Functions-Logs prüfen; Budget-Alarm für Functions und Firestore einrichten.
- [ ] End-to-End testen: neues Mitglied → Push „Neues Mitglied“; Standort > 10 Minuten alt → genau ein Push „Standort veraltet“ pro Phase; Einladung (Callable) → Push `squad_invite`; keine Koordinaten in Payloads.
- [ ] Tokens werden beim Abmelden entfernt, max. 10 pro Nutzer; ungültige Tokens entfernt der Sender automatisch. `alertState` liegt in der server-only Collection und wird beim Verlassen/Löschen aufgeräumt.
- [ ] Auf Android 13+ Benachrichtigungs-Erlaubnis im Onboarding geprüft; auf iOS den System-Dialog nicht beim Kaltstart ohne Kontext auslösen.

## 3. Android-Release

- [ ] Version in `apps/android/app/build.gradle.kts` erhöhen (`versionCode`, `versionName`).
- [ ] **[manuell]** Upload-Key/Keystore erzeugen (`keytool -genkeypair ...`), `signingConfigs` lokal in Gradle ergänzen oder über Umgebungsvariablen/CI-Secrets einspeisen; Keystore nie einchecken. Play App Signing aktivieren.
- [ ] Release-`google-services.json` des Produktionsprojekts einsetzen (nicht im Repository).
- [ ] Maps-API-Key für Release-SHA-1 in der Cloud Console freigeben und `MAPS_API_KEY` beim Release-Build setzen.
- [ ] `./gradlew testDebugUnitTest` (8 Tests) grün.
- [ ] `./gradlew assembleDebug` grün; `./gradlew bundleRelease` mit eigenem Signing erzeugen und mit `bundletool`/`apksigner` prüfen.
- [ ] App-Icon prüfen: adaptives Icon (`mipmap-anydpi-v26`), monochrome Variante für Themed Icons (`mipmap-anydpi-v33`), Legacy-PNGs (`mipmap-*dpi`) und Play-Icon `apps/android/play/icon-512.png`; Manifest nutzt `@mipmap/ic_launcher` und `@mipmap/ic_launcher_round`.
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
- [ ] App-Icon prüfen: `SquadSpot/Assets.xcassets/AppIcon.appiconset` enthält alle iPhone-Größen und das 1024-px-Icon (ohne Transparenz); `ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon` in `project.yml`; im Simulator/Home-Bildschirm kontrollieren. Startfarbe `LaunchBackground` in `Info.plist`/Asset-Katalog prüfen.
- [ ] Build und Tests in Xcode auf Simulator und Gerät; CI-Workflow `ios-ci.yml` grün (Build ohne Signing auf `macos-latest`).
- [ ] Info.plist-Keys prüfen: `NSLocationWhenInUseUsageDescription`, `NSLocationAlwaysAndWhenInUseUsageDescription`, `UIBackgroundModes` (`location`, `remote-notification`), URL-Scheme `squadspot`, `FirebaseAppDelegateProxyEnabled = false`.
- [ ] Push auf echtem Gerät prüfen: Nachricht kommt im Vordergrund als Banner und im Hintergrund als System-Banner an; Tap öffnet das Squad; Widget aktualisiert sich.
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

- [ ] Android: Widget platzieren, 4 Mitglieder sichtbar, Refresh (↻) lädt neu, Tipp öffnet `squadspot://squad/{squadId}` mit dem ausgewählten Squad (nicht ein anderes Squad), Verhalten bei 0 Mitgliedern und bei pausierten Mitgliedern.
- [ ] Android: `adb shell am start -a android.intent.action.VIEW -d "squadspot://squad/{squadId}"` bei kalter und warmer App; Squad wird nach dem Laden ausgewählt.
- [ ] Android: System-Push im Hintergrund (Kanal `squadspot_updates`, Icon `ic_stat_location`) und lokale Notification im Vordergrund; Tap öffnet das Squad.
- [ ] Android: Widget nach App-Neustart, Akku-Optimierung aktiv/deaktiviert und nach 15+ Minuten prüfen.
- [ ] iOS Small/Medium/`accessoryRectangular`: Snapshot vom ausgewählten Squad, 0 Mitglieder, > 4 Mitglieder (max. 4), Pause/Alt-Darstellung.
- [ ] iOS: `squadspot://squad/{squadId}` bei kalter App (vor Login), bei warmer App und aus dem Widget; Squad wird nach dem Laden ausgewählt.
- [ ] iOS: Widget auf Sperrbildschirm hinzufügen; Timeline-Refresh nach Upload/Einstellungsänderung/Push.
- [ ] Push-Inhalte: keine Koordinaten in Payloads oder Notification-Texten; auf dem Sperrbildschirm erscheinen nur Anzeigename, Squad-Name und Zeitangabe (Datenschutzerklärung prüfen).

### Sicherheit (Rules & Functions)

- [ ] Emulator-Suite (`npm test`) grün: 20 Fälle.
- [ ] Web-Unit-Tests (`cd apps/web && npm test`) grün: 15 Fälle; `npm run build` ohne Fehler; `dist` enthält keine Secrets (`.env.local` ist ignoriert).
- [ ] Web-Regeln mit zwei Konten prüfen: fremdes Profil/Squad ohne Mitgliedschaft lesbar? (muss scheitern); niemand kann per Web Standorte schreiben; Karte zeigt nur Mitglieder gemeinsamer Squads mit aktivem Teilen.
- [ ] Cloud Functions: `cd shared/firestore/functions && npm test` grün (TypeScript-Build + 9 Unit-Tests); `alertState` ist für Clients gesperrt.
- [ ] Manuell mit zwei echten Konten: fremdes Profil ohne gemeinsamen Squad lesen/schreiben (muss scheitern), Squad-Liste abfragen (muss scheitern), fremde `activeSquadIds` erweitern (muss scheitern), Standort mit falscher Präzision/Squad-Liste schreiben (muss scheitern), pausiertes Standort-Dokument lesen (muss scheitern).
- [ ] `firebase emulators:exec` lokal und CI-Workflow grün.

### Web (`apps/web`)

- [ ] Einrichtungsseite erscheint ohne `.env.local`; mit eingetragenem `apiKey`/`appId` erscheint die Anmeldeseite.
- [ ] Registrierung (Anzeigename, E-Mail, Passwort ≥ 8 Zeichen), Anmeldung, Passwort-Reset und Abmeldung; deutsche Fehlermeldungen bei falschen Zugangsdaten, bereits verwendeter E-Mail und fehlenden Regeln.
- [ ] Squad erstellen → Invite-Code kopieren; in der App mit zweitem Konto beitreten → Web zeigt das Mitglied mit Live-Pin, Distanz, Akku und Status; Squad-Umschalter bei mehreren Squads.
- [ ] Pausiert das Mitglied in der App, verschwindet der Pin und der Status zeigt „Pausiert“; nach Fortsetzen erscheint der Pin wieder.
- [ ] Die Web-App fragt nie nach dem Standort, schreibt keine `locations/{uid}`-Dokumente und keine FCM-Tokens; Hinweis „Standort teilen nur in der App“ ist sichtbar.
- [ ] Heller/dunkler Modus (Systemeinstellung), Desktop und schmales Fenster/Smartphone (Karte oben, Panel darunter), Tastaturbedienung der Formulare und Mitgliederzeilen.
- [ ] Seite neu laden: Sitzung bleibt erhalten; abgelaufene/ungültige Konfiguration zeigt eine verständliche Meldung.
- [ ] Hosting-Deploy unter `https://squadspot-67.web.app` (SPA-Rewrite, HTTPS, Cache) und Kartenkacheln von OpenStreetMap inklusive Attribution sichtbar.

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
