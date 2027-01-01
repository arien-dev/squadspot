# SquadSpot — Release-Checkliste

Diese Checkliste führt von einem frischen Supabase-Projekt zu einer veröffentlichungsfähigen Android- und iOS-Version. Punkte mit **[manuell]** lassen sich nicht durch Repository-Code erledigen, weil sie Konten, Schlüssel oder Store-Konsolen betreffen.

## 1. Supabase-Projekt (kostenlos, Production)

- [ ] Auf [supabase.com/dashboard](https://supabase.com/dashboard) ein Projekt anlegen (Free-Tarif, keine Kreditkarte); Region `Central EU (Frankfurt)` wählen; Datenbank-Passwort sicher speichern.
- [ ] SQL-Migration `shared/supabase/migrations/0001_init.sql` im SQL Editor ausführen („Success. No rows returned“); Tabellen `profiles`, `squads`, `locations` und den öffentlichen Storage-Bucket `avatars` prüfen.
- [ ] Optional pg_cron unter **Database → Extensions** aktivieren und die Migration erneut ausführen (Aufräumjob für abgelaufene Standorte).
- [ ] **Authentication → Sign In / Providers → Email:** Anbieter aktiv, **Confirm email aus**.
- [ ] Auth-Rate-Limits prüfen und unter **Authentication → SMTP Settings** eigenen SMTP-Versand eintragen (z. B. Brevo/Resend); der eingebaute Test-Mailversand liefert nur an Team-Adressen des eigenen Supabase-Projekts, nicht an Freunde.
- [ ] GitHub-Variablen `SUPABASE_URL`, `SUPABASE_ANON_KEY` (Publishable key `sb_publishable_...` oder Legacy `anon public`; für Android zusätzlich `MAPS_API_KEY`) unter **Settings → Secrets and variables → Actions → Variables** anlegen. Keinen `service_role`-Key und keinen `sb_secret_...`-Key hinterlegen. Die Variablen versorgen Apps, CI und Keep-Alive, nicht Cloudflare Pages.
- [ ] **Cloudflare Pages** (Free, keine Kreditkarte): Auf [dash.cloudflare.com](https://dash.cloudflare.com) unter **Workers & Pages → Create → Pages → Connect to Git** das Repository `squadspot` verbinden. **Project name** z. B. `squadspot-max` (weltweit eindeutig, ergibt `https://<projektname>.pages.dev`), **Production branch** `main`, **Root directory** `apps/web`, Framework preset `Vite`, **Build command** `npm run build`, **Build output directory** `dist`; unter **Environment variables** (Production) `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` und `NODE_VERSION=22` setzen → **Save and Deploy** → Web-App unter `https://<projektname>.pages.dev/` erreichbar.
- [ ] **Authentication → URL Configuration:** Site URL = Cloudflare-Adresse (`https://<projektname>.pages.dev/`), Redirect URLs = `https://<projektname>.pages.dev/**` und ggf. `http://localhost:3000/**`. Nach einer eigenen Domain ebenfalls anpassen.
- [ ] Cloudflare-Variablen geändert bzw. ergänzt → **Deployments → ⋯ → Retry deployment** (Vite bettet die Supabase-Werte beim Build ein).
- [ ] **Actions → Supabase Keep-Alive → Run workflow** → `HTTP 200`; täglicher Ping verhindert das Pausieren nach 7 Tagen Inaktivität.
- [ ] SQL-Tests lokal/CI grün: `cd shared/supabase/tests && npm ci && npm test` (110 Fälle).
- [ ] **[manuell]** Backups: Im Free-Tarif nicht enthalten. Vor einem öffentlichen Start entscheiden, ob ein kostenpflichtiger Tarif mit Backups nötig ist; andernfalls Export über **Database → Backups** (nur bei bezahlten Tarifen) bzw. regelmäßiger `pg_dump` einplanen.
- [ ] Keine echten Zugangsdaten im Repository oder in der Web-App; der Publishable-/anon-Key ist öffentlich, der `service_role`-Key bzw. `sb_secret_...` bleibt geheim.

## 2. Hinweise (lokal, kein Fern-Push)

- [ ] Android: Lokale Hinweise für neue Squad-Mitglieder und Standorte > 10 Minuten (einmal pro Stale-Phase) erscheinen, solange der Foreground-Service läuft; Kanal `squadspot_updates`, Icon `ic_stat_location`, Deduplizierung prüfen.
- [ ] Android: Tipp auf eine lokale Benachrichtigung öffnet das Squad (`squadspot://squad/{squadId}` bzw. `squadId`-Extra).
- [ ] iOS: Lokale Hinweise erscheinen bei aktiver App; Tipp öffnet das Squad; keine APNs-/FCM-Registrierung, kein `aps-environment`, kein `remote-notification`-Hintergrundmodus.
- [ ] Entscheidung dokumentieren: Echtes Hintergrund-Push ist bewusst nicht enthalten (würde kostenpflichtigen Apple-Developer-Account und einen Push-Dienst voraussetzen).
- [ ] Auf Android 13+ Benachrichtigungs-Erlaubnis im Onboarding geprüft; auf iOS den System-Dialog nicht beim Kaltstart ohne Kontext auslösen.

## 3. Android-Release

- [ ] Version in `apps/android/app/build.gradle.kts` erhöhen (`versionCode`, `versionName`).
- [ ] **[manuell]** Upload-Key/Keystore erzeugen, `signingConfigs` lokal in Gradle ergänzen oder über Umgebungsvariablen/CI-Secrets einspeisen; Keystore nie einchecken. Play App Signing aktivieren.
- [ ] Maps-API-Key für Release-SHA-1 in der Google Cloud Console freigeben und `MAPS_API_KEY` beim Release-Build setzen.
- [ ] `./gradlew testDebugUnitTest` (20 Tests) grün.
- [ ] `./gradlew assembleDebug` grün; `./gradlew bundleRelease` mit eigenem Signing erzeugen und mit `bundletool`/`apksigner` prüfen.
- [ ] App-Icon prüfen: adaptives Icon (`mipmap-anydpi-v26`), monochrome Variante für Themed Icons (`mipmap-anydpi-v33`), Legacy-PNGs (`mipmap-*dpi`) und Play-Icon `apps/android/play/icon-512.png`; Manifest nutzt `@mipmap/ic_launcher` und `@mipmap/ic_launcher_round`.
- [ ] ProGuard/R8: Release-Build auf Serialisierungs-/Glance-/Supabase-Fehler testen (Mapping-Datei archivieren); Keep-Regeln in `proguard-rules.pro` prüfen.
- [ ] `android:allowBackup="false"` beibehalten; Data-Extraction-Rules prüfen.
- [ ] Widget-Provider (`squadspot_widget_info.xml`) und Deep-Link-Intent-Filter im Release-Manifest (`aapt2 dump xmltree`) gegenprüfen.
- [ ] Play Console: Data-Safety-Formular gemäß `docs/PRIVACY_AND_PERMISSIONS.md`, Berechtigungserklärungen für `ACCESS_BACKGROUND_LOCATION` (Video-/Textnachweis für die zentrale Funktion „Live-Standort-Teilen“) und `FOREGROUND_SERVICE_LOCATION` hinterlegen.
- [ ] Interne Testspur (Internal Testing) mit mindestens zwei Geräten (eines Samsung) und zwei Konten durchlaufen.

## 4. iOS-Release

- [ ] Version in `apps/ios/project.yml` erhöhen (`MARKETING_VERSION`, `CURRENT_PROJECT_VERSION`), danach `xcodegen generate`.
- [ ] **[manuell]** Im Apple Developer Portal App ID `de.ariendev.squadspot` und `de.ariendev.squadspot.widget` anlegen; App Group `group.de.ariendev.squadspot` für beide aktivieren. (Push-Capability wird nicht mehr benötigt.)
- [ ] Distribution-Profile/Team in Xcode wählen.
- [ ] `apps/ios/SquadSpot/Core/Config/SupabaseConfig.swift`: echte Project URL und Publishable key (oder Legacy anon key) eintragen (nicht einchecken; die CI injiziert die Werte aus den Repository-Variablen).
- [ ] App-Icon prüfen: `SquadSpot/Assets.xcassets/AppIcon.appiconset` enthält alle iPhone-Größen und das 1024-px-Icon (ohne Transparenz); `ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon` in `project.yml`; im Simulator/Home-Bildschirm kontrollieren. Startfarbe `LaunchBackground` prüfen.
- [ ] Build und Tests in Xcode auf Simulator und Gerät; CI-Workflow `ios-ci.yml` grün (Build ohne Signing auf `macos-latest`, Xcode ≥ 16.3 wegen supabase-swift 2.56.0).
- [ ] Info.plist-Keys prüfen: `NSLocationWhenInUseUsageDescription`, `NSLocationAlwaysAndWhenInUseUsageDescription`, `UIBackgroundModes` (`location`), URL-Scheme `squadspot`. Keine Firebase-/APNs-Einträge mehr.
- [ ] Auf echtem Gerät prüfen: Anmeldung, Karte, Widget, lokaler Hinweis bei aktivem App-Zustand, Tap öffnet Squad.
- [ ] `PrivacyInfo.xcprivacy` mit tatsächlich genutzten Required-Reason-APIs abgleichen (UserDefaults, Dateisystem, Systembootzeit). Bei neuen APIs ergänzen.
- [ ] Datenschutz-Nutrition-Labels in App Store Connect gemäß `docs/PRIVACY_AND_PERMISSIONS.md`; App Privacy „Tracking: nein“.
- [ ] App-Review-Hinweis: Hintergrundstandort wird nur bei aktivem Teilen und vorhandenem Squad genutzt; Demo-Konto mit zwei Accounts/Squads im Review-Notizfeld beschreiben.
- [ ] TestFlight-Test mit zwei Geräten (Widget Small/Medium/Lock Screen, Deep Link, Pause, Timer, Konto löschen).

## 5. Store-Unterlagen und Recht

- [ ] **[manuell]** Datenschutzerklärung mit erreichbarer Kontaktadresse veröffentlichen (URL in beiden Stores); Supabase (Backend), Cloudflare (Hosting der Web-App) und GitHub (Repository/CI) als Auftragsverarbeiter/Drittanbieter sowie OpenStreetMap-Kacheln (Web-Karte) nennen.
- [ ] **[manuell]** Nutzungsbedingungen/Community-Regeln prüfen (Standortteilen unter Freunden, Missbrauchsmeldung).
- [ ] App-Titel, Untertitel, Beschreibung, Keywords, Screenshots (Deutsch, ggf. Englisch) und Altersfreigabe festlegen.
- [ ] Namens-/Markenrechte für „SquadSpot“ klären; Bundle IDs und App-Name sind konsistent.
- [ ] Support-/Kontakt-E-Mail und Support-URL einrichten.

## 6. QA-Matrix vor der Freigabe

### Funktionale Fälle (mit mindestens zwei Konten und zwei Geräten)

- [ ] Registrierung, Anmeldung, Abmeldung, Passwort-Reset; deutsche Fehlermeldungen bei falschen Zugangsdaten/Offline.
- [ ] Passwort-Reset: E-Mail-Link öffnet die Web-App mit „Neues Passwort“, Speichern funktioniert, Anmeldung mit dem neuen Passwort klappt. Abgelaufener/ungültiger Link zeigt „Der Link ist ungültig oder abgelaufen …“ (eigener SMTP-Versand bzw. Team-Adresse vorausgesetzt).
- [ ] Squad erstellen → Code erscheint (6 Zeichen, uppercase) → zweites Konto tritt bei → beide sehen einander.
- [ ] Falscher/kleingeschriebener Code, eigener Code erneut, doppelter Beitritt, 31. Squad, 51. Mitglied: saubere Fehlermeldung.
- [ ] Squad verlassen als Mitglied (andere sehen die Person nicht mehr); als Owner mit verbleibendem Mitglied (Owner wechselt, Text stimmt); als letztes Mitglied (Squad wird gelöscht).
- [ ] **Pause:** Ein-Tap-Stopp → innerhalb von Sekunden kein Standort mehr für andere, Status „Pausiert“; Fortsetzen → neuer Fix erscheint.
- [ ] **Timer:** 1 h/4 h/bis morgen → Status pausiert bis Ablauf; App im Hintergrund/Vordergrund; nach Ablauf teilt der Client automatisch wieder.
- [ ] **Präzision:** Wechsel auf „Grob“ → Koordinaten in der `locations`-Zeile auf zwei Nachkommastellen gerundet; Wechsel zurück auf „Präzise“.
- [ ] **Kein Squad:** Nach Verlassen des letzten Squads stoppt Tracking, die `locations`-Zeile wird gelöscht, kein Widget-Pin.
- [ ] **Aktualität:** < 2 Min. Puls-Ring; 2–5 Min. live ohne Puls; > 5 Min. „alt“; > 24 h unsichtbar/durch pg_cron gelöscht.
- [ ] **Distanz/Akku:** Plausible Werte für zwei Geräte; pausierte Mitglieder ohne Distanz; „Du“-Markierung für das eigene Konto.
- [ ] **Konto löschen:** falsches Passwort (Fehler, Konto bleibt), richtiges Passwort (Konto, Profil, Standort, Squads bereinigt, Abmeldung); danach erneute Anmeldung schlägt fehl.
- [ ] **Berechtigungen:** Verweigern und später in Einstellungen erteilen; „Beim Verwenden“ ohne „Immer“; App-Neustart; Android 13+ Benachrichtigungen aus.
- [ ] **Reboot/Geräteneustart:** Android-Service/Widget-Background-Refresh, iOS Significant-Change-Monitoring.

### Widgets und Deep Links

- [ ] Android: Widget platzieren, 4 Mitglieder sichtbar, Refresh (↻) lädt neu, Tipp öffnet `squadspot://squad/{squadId}` mit dem ausgewählten Squad, Verhalten bei 0 Mitgliedern und bei pausierten Mitgliedern.
- [ ] Android: `adb shell am start -a android.intent.action.VIEW -d "squadspot://squad/{squadId}"` bei kalter und warmer App; Squad wird nach dem Laden ausgewählt.
- [ ] Android: Lokale Benachrichtigung (Kanal `squadspot_updates`, Icon `ic_stat_location`) bei neuem Mitglied und bei > 10 Minuten altem Standort; Tap öffnet das Squad.
- [ ] Android: Widget nach App-Neustart, Akku-Optimierung aktiv/deaktiviert und nach 15+ Minuten prüfen.
- [ ] iOS Small/Medium/`accessoryRectangular`: Snapshot vom ausgewählten Squad, 0 Mitglieder, > 4 Mitglieder (max. 4), Pause/Alt-Darstellung.
- [ ] iOS: `squadspot://squad/{squadId}` bei kalter App (vor Login), bei warmer App und aus dem Widget; Squad wird nach dem Laden ausgewählt.
- [ ] iOS: Widget auf Sperrbildschirm hinzufügen; Timeline-Refresh nach Upload/Einstellungsänderung/lokalem Hinweis.
- [ ] Lokale Hinweise: keine Koordinaten in Text oder Payload; auf dem Sperrbildschirm erscheinen nur Anzeigename, Squad-Name und Zeitangabe (Datenschutzerklärung prüfen).

### Sicherheit (Datenbank & RLS)

- [ ] SQL-Tests (`cd shared/supabase/tests && npm test`) grün: 110 Fälle; CI-Workflow `supabase-ci.yml` grün.
- [ ] Web-Unit-Tests (`cd apps/web && npm test`) grün: 25 Fälle; `npm run build` ohne Fehler; `dist` enthält keine Secrets.
- [ ] Mit zwei echten Konten ohne gemeinsamen Squad prüfen: fremdes Profil nicht lesbar, Squad-Tabelle liefert keine Zeilen, fremde Standorte nicht lesbar (z. B. per Browser-Konsole mit dem Publishable-/anon-Key und dem JWT eines Kontos).
- [ ] Mit zwei Konten in einem gemeinsamen Squad prüfen: direkter `profiles`-Select liefert nur die eigene Zeile; `get_squad_members` liefert keine E-Mail und keine `active_squad_ids`; ein Mitglied kann dem anderen nicht in dessen andere Squads folgen, ohne den Code zu kennen.
- [ ] Direkte Schreibversuche als `authenticated` (Profil-Spalten `email`/`active_squad_ids`, Squad-Insert, Standort-Insert, Profilbild-Pfad mit fremder UID) werden abgelehnt.
- [ ] Storage `avatars`: Profilbild in den eigenen Ordner hochladen funktioniert; Schreiben/Löschen im Ordner eines anderen Kontos wird per Storage-RLS abgelehnt; fremde Avatare sind nicht auflistbar; öffentliche URL zeigt das Bild; Konto löschen in der Web-App entfernt die Datei.
- [ ] Der Publishable-/anon-Key allein liefert keine Daten (nur `[]`), RPCs sind ohne Anmeldung gesperrt.
- [ ] SQL-Migration erneut ausführen: keine Fehler, Daten bleiben erhalten.
- [ ] Realtime mit zwei Konten prüfen: Standort-Update erscheint innerhalb weniger Sekunden; pausiertes Mitglied verschwindet; ohne gemeinsamen Squad kommen keine Ereignisse an.

### Web (`apps/web`)

- [ ] Einrichtungsseite erscheint ohne `.env.local`; mit eingetragenen Werten erscheint die Anmeldeseite.
- [ ] Registrierung (Anzeigename, E-Mail, Passwort ≥ 8 Zeichen), Anmeldung, Passwort-Reset („Neues Passwort“-Formular) und Abmeldung; deutsche Fehlermeldungen bei falschen Zugangsdaten, bereits verwendeter E-Mail und fehlenden Regeln.
- [ ] Squad erstellen → Invite-Code kopieren; in der App mit zweitem Konto beitreten → Web zeigt das Mitglied mit Live-Pin, Distanz, Akku und Status; Squad-Umschalter bei mehreren Squads.
- [ ] Pausiert das Mitglied in der App, verschwindet der Pin und der Status zeigt „Pausiert“; nach Fortsetzen erscheint der Pin wieder.
- [ ] Browser fragt erst nach Klick auf „Standort einmalig teilen“ nach dem Standort; danach erscheint „Einmalig im Browser geteilt von …“ in der Mitgliederliste und der Standort ist 1 Stunde sichtbar (danach ausgeblendet).
- [ ] **Safari auf iPadOS (echtes Gerät, HTTPS):** Tippen auf „Standort einmalig teilen“ öffnet den Systemdialog „Standort teilen?“; „Erlauben“ teilt den Standort, „Nicht erlauben“ zeigt die Fehlermeldung mit Anleitung für die Safari-Einstellungen. In einer eingebetteten Vorschau (iframe) erscheint der Hinweis „In neuem Tab öffnen“; als Home-Screen-App zeigt die Seite nach spätestens 20 Sekunden einen Hinweis statt endlos zu laden.
- [ ] **Profilbilder (Web):** In den Einstellungen ein Bild auswählen → Zuschnitt auf 256 px JPEG, sofortiger Upload, Bild erscheint in Einstellungen, Kopfzeile, Mitgliederliste und Karten-Pin; „Profilbild entfernen“ löscht die Datei und zeigt wieder Initialen; nach Reload bleibt das Bild erhalten; Konto löschen in der Web-App entfernt es.
- [ ] Einstellungen: Anzeigename ändern, Konto löschen (E-Mail-Konto mit Passwort, Google-Konto mit Bestätigung), „Made with <3 by arien-dev“ sichtbar; Squad umbenennen und verlassen funktioniert.
- [ ] Sprachumschalter DE/EN übersetzt die ganze Oberfläche (inkl. `/impressum`, `/datenschutz`); Design-Umschalter System/Hell/Dunkel ändert die Seite sofort und bleibt nach Reload erhalten; `/impressum` und `/datenschutz` laden auch direkt (Deep Link).
- [ ] „Mit Google fortfahren“ leitet zu Google und legt bei Erfolg ein Konto mit Anzeigename (Google-Name) an.
- [ ] Heller/dunkler Modus, Desktop und schmales Fenster/Smartphone (Karte oben, Panel darunter), Tastaturbedienung der Formulare und Mitgliederzeilen.
- [ ] Seite neu laden: Sitzung bleibt erhalten; abgelaufene/ungültige Konfiguration zeigt eine verständliche Meldung.
- [ ] Cloudflare-Pages-Deploy unter `https://<projektname>.pages.dev/` (HTTPS, absolute Assets) und Kartenkacheln von OpenStreetMap inklusive Attribution sichtbar; fehlende Supabase-Variablen zeigen die Einrichtungsseite, nach Ergänzen und „Retry deployment“ die Anmeldeseite.

### Qualität und Darstellung

- [ ] Heller und dunkler Modus auf beiden Plattformen (Token-Werte, Kontraste, Live-Akzent nur für aktive Status).
- [ ] Dynamic-Type-/Schriftgrößen (iOS Größere Schrift, Android Schriftgröße), kleine Displays (iPhone SE/Android 360 dp), große Displays/Tablet.
- [ ] Karte im hellen und dunklen Modus, Bottom-Sheet/Members-Sheet kollabieren/expandieren, Karte bleibt bei kollabiertem Sheet bedienbar.
- [ ] Tastatur verdeckt keine Buttons (Auth, Squads).
- [ ] Ladezustände und Doppel-Tap-Schutz bei allen Netzaktionen; Offline-Verhalten mit klaren Meldungen.
- [ ] Akkuverbrauch über 1 Stunde Bewegung/Stillstand messen; Intervalle und Stillstands-Timeout (2 Min. / 5 Min.) plausibilisieren.
- [ ] Crash-freier Lauf (Play Vitals/Xcode Organizer) während der Testphase.

## 7. Veröffentlichung und danach

- [ ] Android: Internal → Closed Testing → Production mit gestaffeltem Rollout; App-Signing-Key sicher archivieren.
- [ ] iOS: TestFlight → App-Review → manuelle Freigabe; Phased Release aktivieren.
- [ ] Release-Tag im Repository setzen, APK/AAB-Hash und Xcode-Archiv-Version dokumentieren.
- [ ] Nach dem Rollout: Supabase-Logs (Auth-Fehler, API-Fehlerraten), Absturzraten und negative Bewertungen beobachten; Keep-Alive-Workflow prüfen.
- [ ] Rollback-Plan: vorherige App-Version in den Stores; SQL-Änderungen rückwärtskompatibel gestalten (neue Spalten/Funktionen zuerst, alte erst später entfernen).
