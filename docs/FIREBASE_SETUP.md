# SquadSpot — Firebase einrichten

Diese Anleitung führt Schritt für Schritt durch die Einrichtung. Sie beginnt mit einer kurzen Erklärung, was Firebase ist und welche Teile SquadSpot nutzt.

## 1. Was ist Firebase?

Firebase ist Googles Backend-Plattform für Apps. SquadSpot betreibt keinen eigenen Server für Konten, Daten oder Push. Stattdessen nutzt die App diese Firebase-Bausteine:

| Baustein | Aufgabe in SquadSpot |
|---|---|
| **Firebase-Projekt** | Container für alle Dienste, API-Keys und Konfigurationsdateien. Android- und iOS-App werden als eigene „Apps“ mit ihren Bundle-IDs registriert. |
| **Firebase Authentication** | Verwaltet Benutzerkonten mit E-Mail und Passwort. Die Passwörter speichert Firebase; SquadSpot erhält pro Konto eine eindeutige UID. |
| **Cloud Firestore** | Echtzeit-Dokumentendatenbank. Sie enthält `users/{uid}`, `squads/{squadId}` und `locations/{uid}`. Security Rules legen fest, wer was lesen und schreiben darf. Alles andere ist standardmäßig verboten. |
| **Firebase Cloud Messaging (FCM)** | Transportweg für Push-Nachrichten an Android und iOS. Jedes Gerät registriert einen Token in `users/{uid}.fcmTokens`. |
| **Cloud Functions for Firebase** | Der FCM-Sender im Ordner `shared/firestore/functions` (TypeScript). Die Funktionen reagieren auf Firestore-Änderungen, laufen alle 15 Minuten per Zeitplan und stellen einen Callable-Endpunkt für Einladungen bereit. |
| **Google Maps SDK for Android** | Kartenanzeige in der Android-App. Der API-Key wird in der Google Cloud Console für dasselbe Projekt erstellt. |
| **Firebase Hosting** | Optional: liefert die Web-App (`apps/web`) unter `squadspot-67.web.app` oder einer eigenen Domain aus. |
| **Apple Push Notification service (APNs)** | Transportweg für Push-Nachrichten an iPhones. Der APNs-Schlüssel wird bei Apple erstellt und in Firebase hochgeladen. |

Zusätzlich wichtig:

- **Firebase-Tarife:** Der kostenlose **Spark**-Tarif reicht für Authentication und Firestore zum Ausprobieren. **Cloud Functions (2. Generation)**, **Cloud Scheduler** (für die 15-Minuten-Prüfung) und die **Firestore-TTL-Policy** brauchen den **Blaze**-Tarif („Pay as you go“). Bei kleinen Squads bleiben die Kosten meist im kostenlosen Kontingent; richte trotzdem einen Budget-Alarm in Google Cloud ein.
- **Konfigurationsdateien:** `google-services.json` (Android), `GoogleService-Info.plist` (iOS) und `.env.local` (Web, mit `VITE_FIREBASE_API_KEY` und `VITE_FIREBASE_APP_ID`) verbinden die App mit dem Projekt. Sie enthalten Projekt-IDs und API-Keys und stehen in `.gitignore`, werden also nicht eingecheckt. Die `.example`-Dateien im Repository sind nur Platzhalter für CI-Builds und die Einrichtungsseite der Web-App.
- **Keine Geheimnisse im Client:** Die Konfigurationsdateien sind keine Admin-Schlüssel. Der FCM-Versand läuft ausschließlich serverseitig über Cloud Functions mit dem Dienstkonto von Firebase.

## 2. Firebase-Projekt anlegen

1. Öffne die [Firebase Console](https://console.firebase.google.com/) und lege ein Projekt mit der ID **`squadspot-67`** an (oder öffne das vorhandene Projekt). Google Analytics ist nicht nötig; die App nutzt es nicht.
2. Die Projekt-ID ist im Repository bereits voreingestellt: `shared/firestore/.firebaserc` (Rules, Functions, Emulator) und `apps/web/.firebaserc` (Hosting) zeigen auf `squadspot-67`. Die CLI-Befehle unten nutzen automatisch dieses Projekt; `--project squadspot-67` ist optional.
3. Wechsle oben links in der Tarifauswahl auf **Blaze**, falls du Cloud Functions und TTL nutzen willst (siehe oben).

## 3. Authentication einrichten

1. In der Console: **Build → Authentication → Erste Schritte**.
2. Unter **Sign-in method** den Anbieter **E-Mail/Passwort** aktivieren und speichern.
3. Optional, aber empfohlen: unter **Authentication → Settings** den E-Mail-Enumerationsschutz („Email enumeration protection“) einschalten.

SquadSpot nutzt nur E-Mail/Passwort. Google-, Apple- oder anonyme Anmeldung sind nicht implementiert.

## 4. Firestore, Rules und TTL

1. **Build → Firestore Database → Datenbank erstellen**. Wähle den **Produktionsmodus** und eine Region in der Nähe deiner Nutzer (z. B. `europe-west3`). Die Region lässt sich später nicht ändern.
2. Melde die Firebase CLI einmalig an und verknüpfe das Projekt (vom Repository-Root aus):

   ```bash
   cd shared/firestore
   npx firebase login
   # Optional: anderes Projekt wählen (Standard ist bereits squadspot-67):
   # npx firebase use --add
   ```

3. Security Rules und Indexe deployen:

   ```bash
   npx firebase deploy --only firestore:rules,firestore:indexes --project <PROJECT_ID>
   ```

   Die Rules verbieten standardmäßig alles. Erlaubt sind nur die Zugriffe laut [SCHEMA.md](SCHEMA.md). `firestore.indexes.json` ist absichtlich leer, weil die Clients nur per Dokument-ID lesen. Die Collection `alertState` ist rein serverseitig und für Clients komplett gesperrt.

4. **TTL-Policy** für `locations/{uid}.expiresAt` aktivieren (einmalig, braucht die [Google Cloud CLI](https://cloud.google.com/sdk/docs/install) mit Anmeldung):

   ```bash
   gcloud firestore fields ttls update expiresAt \
     --collection-group=locations \
     --enable-ttl \
     --project=<PROJECT_ID>
   ```

   Die Rules machen abgelaufene Standorte sofort unsichtbar. Der TTL-Job löscht die Dokumente danach innerhalb von etwa 24 Stunden.

5. Optional: Rules im Emulator testen (läuft ohne echtes Firebase-Projekt):

   ```bash
   cd shared/firestore
   npm ci
   npx firebase emulators:exec --config firebase.json --project demo-squadspot --only firestore "npm test"
   ```

## 5. Cloud Functions deployen (FCM-Sender)

Der Sender liegt in `shared/firestore/functions` und braucht den **Blaze**-Tarif:

```bash
cd shared/firestore
npx firebase deploy --only functions --project <PROJECT_ID>
```

Beim ersten Deployment fragt die CLI, ob sie benötigte APIs aktivieren darf (Cloud Functions, Cloud Build, Artifact Registry, Eventarc, Pub/Sub, Cloud Scheduler). Bestätige das; die erste Einrichtung dauert einige Minuten.

Danach sind vier Funktionen aktiv (Standardregion `europe-west1`, änderbar über die Konstante `REGION` in `shared/firestore/functions/src/index.ts` oder die Umgebungsvariable `FUNCTIONS_REGION` beim Deployment):

| Funktion | Auslöser | Wirkung |
|---|---|---|
| `notifySquadMemberJoined` | Firestore-Update auf `squads/{squadId}` | Wenn ein Mitglied neu hinzukommt, erhalten die bisherigen Mitglieder eine Push-Nachricht (`type = squad_member_joined`). Beim Verlassen werden die zugehörigen `alertState`-Einträge aufgeräumt. |
| `cleanupSquadAlertState` | Firestore-Delete auf `squads/{squadId}` | Entfernt alle `alertState`-Einträge des gelöschten Squads. |
| `notifyStaleLocations` | Zeitplan alle 15 Minuten (`Europe/Berlin`) | Meldet aktiven Mitgliedern einmal pro „veralteter“ Phase, wenn der Standort eines Squad-Mitglieds länger als 10 Minuten nicht aktualisiert wurde (`type = squad_location_stale`). Der Zustand liegt in `alertState/{squadId}_{memberUid}`. |
| `sendSquadInvite` | Callable Function | Ein angemeldetes Squad-Mitglied kann mit `{ squadId, email }` eine Einladung an ein bestehendes Konto senden (`type = squad_invite`). Die Antwort ist immer `{ ok: true }`, damit sich Konten nicht über die Funktion aufspüren lassen. |

Die Nachrichten enthalten Titel, Text und die Datenfelder `type`, `squadId`, ggf. `memberUid`/`inviteCode`, aber **nie Koordinaten**. Ungültige FCM-Tokens entfernt der Sender automatisch aus `users/{uid}.fcmTokens`. Der Callable-Endpunkt `sendSquadInvite` ist optional und in der App-Oberfläche noch nicht verdrahtet; zum Teilen nutzt die App Invite-Code und Deep Link.

Lokal prüfen (ohne Firebase-Projekt):

```bash
cd shared/firestore/functions
npm ci
npm test        # TypeScript-Build + 9 Unit-Tests
```

Logs ansehen:

```bash
npx firebase functions:log --project <PROJECT_ID>
```

## 6. Android-App registrieren und Maps-Key erstellen

1. **Projekteinstellungen → Allgemein → Deine Apps → App hinzufügen → Android**:
   - Android-Paketname: `de.ariendev.squadspot`
   - Spitzname und SHA-1 sind optional. SHA-1 brauchst du nur, wenn du den Maps-Key auf das Paket einschränken willst (empfohlen). Debug-SHA-1 anzeigen:

     ```bash
     cd apps/android
     ./gradlew signingReport
     ```

     Für Release später die SHA-1 des Upload-/Release-Keystores ergänzen.
2. `google-services.json` herunterladen und nach **`apps/android/app/google-services.json`** legen. Die Datei wird von Git ignoriert. Die vorhandene Platzhalterdatei `google-services.json` (Kopie von `.example`) musst du dabei ersetzen.
3. **Google Maps SDK for Android aktivieren:** In der [Google Cloud Console](https://console.cloud.google.com/) beim selben Projekt **APIs & Services → Bibliothek → „Maps SDK for Android“ → Aktivieren**. Google Maps verlangt ein Abrechnungskonto.
4. **API-Key erstellen:** **APIs & Services → Anmeldedaten → Anmeldedaten erstellen → API-Schlüssel**. Unter **API-Einschränkungen** „Android-Apps“ wählen, Paketname `de.ariendev.squadspot` und die SHA-1-Fingerabdrücke (Debug und Release) eintragen. Unter **API-Einschränkungen** zusätzlich nur „Maps SDK for Android“ erlauben.
5. Key bereitstellen, ohne ihn ins Repository zu schreiben (eine der beiden Varianten):

   ```bash
   # a) in ~/.gradle/gradle.properties (nicht im Projekt):
   #    MAPS_API_KEY=DEIN_KEY
   # b) als Umgebungsvariable:
   export MAPS_API_KEY=DEIN_KEY
   ```

6. App bauen und installieren:

   ```bash
   cd apps/android
   ./gradlew testDebugUnitTest assembleDebug
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```

Die App-Icons (adaptiv, monochrom für Themed Icons und Legacy-PNGs) liegen unter `apps/android/app/src/main/res/mipmap-*` und `drawable/ic_launcher_*.xml`. Ein 512-px-Icon für Google Play liegt unter `apps/android/play/icon-512.png`. Der Kanal `squadspot_updates` und das Notification-Icon werden beim App-Start angelegt; deshalb muss die App nach der Installation mindestens einmal geöffnet werden, bevor System-Push-Nachrichten erscheinen können.

## 7. iOS-App registrieren, APNs und App Group einrichten

1. **Projekteinstellungen → Allgemein → Deine Apps → App hinzufügen → iOS**:
   - Bundle-ID: `de.ariendev.squadspot`
   - App-Store-ID und Team-ID kannst du leer lassen; die Team-ID brauchst du später für APNs.
2. `GoogleService-Info.plist` herunterladen und nach **`apps/ios/SquadSpot/GoogleService-Info.plist`** legen. Die Datei wird von Git ignoriert.
   - Die Widget-Extension `de.ariendev.squadspot.widget` nutzt kein Firebase und braucht keine eigene Firebase-App.
3. **Wichtig:** Die Plist muss vorhanden sein, **bevor** du das Xcode-Projekt mit XcodeGen erzeugst, weil XcodeGen Dateien nur beim Generieren aufnimmt:

   ```bash
   cd apps/ios
   xcodegen generate
   open SquadSpot.xcodeproj
   ```

4. **Apple Developer Portal** ([developer.apple.com](https://developer.apple.com/account)):
   - App-ID `de.ariendev.squadspot` mit den Capabilities **Push Notifications** und **App Groups** anlegen.
   - App-ID `de.ariendev.squadspot.widget` mit **App Groups** anlegen.
   - App Group **`group.de.ariendev.squadspot`** für beide App-IDs aktivieren.
   - Unter **Keys** einen **APNs Authentication Key** (`.p8`) mit aktiviertem Apple Push Notifications service erstellen. Key-ID und Team-ID notieren; die Datei nur einmal herunterladen.
5. **Firebase Console:** **Projekteinstellungen → Cloud Messaging → Apple-App-Konfiguration → APNs-Authentifizierungsschlüssel** hochladen (`.p8`, Key-ID, Team-ID, Bundle-ID `de.ariendev.squadspot`).
6. **Xcode:** Für die Targets **SquadSpot** und **SquadSpotWidget** dasselbe Team wählen. Die Entitlements-Dateien enthalten bereits die App Group und `aps-environment = development`. Prüfe unter **Signing & Capabilities**, dass beim App-Target **Push Notifications** und bei beiden Targets **App Groups** erscheinen.
7. Auf einem **echten iPhone** starten (Remote-Push über FCM funktioniert nicht zuverlässig im Simulator). Im Onboarding Schritt 3 „Benachrichtigungen“ erlauben. Die App registriert sich bei jedem Start mit Anmeldung erneut bei APNs und lädt den FCM-Token in `users/{uid}.fcmTokens` hoch.

Hinweis: `FirebaseAppDelegateProxyEnabled` ist in `Info.plist` auf `false` gesetzt. Die App leitet den APNs-Token deshalb selbst in `AppDelegate` an Firebase Messaging weiter. Das ist Absicht.

Das App-Icon liegt als Asset-Katalog unter `apps/ios/SquadSpot/Assets.xcassets/AppIcon.appiconset` (inklusive 1024-px-Icon) und ist in `project.yml` als `AppIcon` gesetzt. Die Startfarbe kommt aus `LaunchBackground.colorset`.

## 8. Web-App (`apps/web`) registrieren und deployen

Die Web-App nutzt dasselbe Firebase-Projekt `squadspot-67` und dieselben Firestore-Regeln. Sie braucht nur Authentication und Firestore – kein FCM, kein Maps-SDK. Die Karte nutzt Leaflet mit OpenStreetMap-Kacheln.

1. **Web-App in Firebase registrieren:** **Projekteinstellungen → Allgemein → Deine Apps → App hinzufügen → Web**. Name z. B. „SquadSpot Web“; Firebase Hosting kannst du direkt mit aktivieren.
2. In der angezeigten Web-App-Konfiguration (npm-Format) die Werte **`apiKey`** und **`appId`** kopieren.
3. Im Repository `apps/web/.env.local` anlegen (Vorlage: `apps/web/.env.example`) und eintragen:

   ```bash
   cd apps/web
   cp .env.example .env.local
   # VITE_FIREBASE_API_KEY=...   (apiKey aus der Console)
   # VITE_FIREBASE_APP_ID=...    (appId aus der Console)
   ```

   Projekt-ID (`squadspot-67`), Auth-Domain und die übrigen Werte sind voreingestellt. `.env.local` wird von Git ignoriert. Ohne diese Datei zeigt die Web-App eine Einrichtungsseite.
4. **Voraussetzungen prüfen:** E-Mail/Passwort unter **Authentication → Sign-in method** aktiviert und Rules aus Abschnitt 4 deployt. `localhost` sowie `squadspot-67.web.app` / `squadspot-67.firebaseapp.com` sind automatisch autorisierte Domains. Für eine eigene Domain: **Authentication → Settings → Authorized domains** ergänzen.
5. **Lokal starten:**

   ```bash
   cd apps/web
   npm ci
   npm run dev        # http://localhost:3000
   npm test           # 15 Unit-Tests
   npm run build      # TypeScript-Check + Produktions-Build nach dist/
   ```

6. **Hosting deployen** (die Konfiguration `apps/web/firebase.json` baut vor dem Upload automatisch neu und zeigt auf `squadspot-67`):

   ```bash
   cd apps/web
   npx firebase login
   npx firebase deploy --only hosting
   ```

   Danach ist die Web-App unter `https://squadspot-67.web.app` erreichbar.
7. **Wichtig:** Standort teilen geht nur in der Android- und iOS-App. Die Web-App schreibt keine `locations/{uid}`-Dokumente und keine FCM-Tokens; sie liest nur, was die Regeln für Mitglieder gemeinsamer Squads freigeben. Wer auf der Web-App registriert, braucht die App auf dem Smartphone, um den eigenen Standort zu teilen.

## 9. Erstes End-to-End-Testprotokoll

Du brauchst zwei Konten und möglichst zwei Geräte (oder ein Gerät + ein Simulator für die Kartendarstellung; Push auf iOS nur mit echtem Gerät):

1. **Konto A** registrieren, Onboarding abschließen (Standort, Hintergrund-Standort, Benachrichtigungen erlauben), ein Squad erstellen und den 6-stelligen Code notieren.
2. **Konto B** registrieren und mit dem Code beitreten. Konto A sollte innerhalb weniger Sekunden eine Push-Nachricht „Neues Mitglied“ bekommen. Wenn nicht: `npx firebase functions:log` prüfen und unter Android 13+ die Benachrichtigungs-Erlaubnis kontrollieren.
3. **Karte & Widget:** Beide Geräte sollten sich live sehen. Widget hinzufügen (Android: Startbildschirm lange drücken → Widgets → SquadSpot; iOS: Startbildschirm/Sperrbildschirm → Widgets → SquadSpot). Tippen öffnet `squadspot://squad/{squadId}` und wählt das Squad.
4. **Deep Link von außen testen:**

   ```bash
   # Android
   adb shell am start -a android.intent.action.VIEW -d "squadspot://squad/ABC123"

   # iOS Simulator
   xcrun simctl openurl booted "squadspot://squad/ABC123"
   ```

5. **Pause:** „Alle teilen stoppen“ → Standort verschwindet bei den anderen, Status zeigt „Pausiert“. „Teilen fortsetzen“ → neuer Standort erscheint.
6. **Veralteter Standort:** Standort-Dokument älter als 10 Minuten werden lassen (z. B. App mit aktivem Teilen beenden und Standort nicht aktualisieren). Innerhalb von 15 Minuten nach Überschreiten sollte einmalig eine Push-Nachricht „Standort veraltet“ kommen.
7. **Einladungs-Funktion (optional):** `sendSquadInvite` mit einem Firebase-Functions-Client aufrufen, z. B. aus der Firebase-Konsole oder einem kleinen Testskript mit Firebase SDK und angemeldetem Squad-Mitglied.
8. **Web-App (`apps/web`):** Auf `http://localhost:3000` (oder `https://squadspot-67.web.app`) ein Konto registrieren, einen Squad erstellen und den Invite-Code in der App mit Konto B beitreten. Die Web-App zeigt Konto B live auf der Karte und in der Mitgliederliste; Konto B teilt seinen Standort nur über die App. Die Web-App selbst fragt nie nach dem Standort und schreibt keine Standorte. Abmelden/Neuladen behält die Sitzung wie bei Firebase Auth üblich.

## 10. Häufige Probleme

| Symptom | Ursache und Lösung |
|---|---|
| `PERMISSION_DENIED` in Firestore | Rules nicht deployt, falsches Projekt (`npx firebase use`) oder E-Mail/Passwort-Anmeldung nicht aktiviert. |
| Registrierung: „E-Mail-Anmeldung ist derzeit nicht aktiviert“ | Authentication → Sign-in method → E-Mail/Passwort aktivieren. |
| Android-Karte bleibt grau | `MAPS_API_KEY` fehlt, „Maps SDK for Android“ nicht aktiviert, Paket-/SHA-1-Einschränkung passt nicht, oder `google-services.json` gehört zu einem anderen Paket. Nach Key-Änderung App neu bauen und installieren. |
| Keine Push-Nachrichten auf Android | Benachrichtigungen nicht erlaubt (Android 13+), falsche `google-services.json`, App nie gestartet (der Kanal `squadspot_updates` wird beim App-Start angelegt), Akku-Optimierung aktiv (Samsung), Functions nicht deployt. |
| Keine Push-Nachrichten auf iOS | APNs-Key nicht in Firebase hochgeladen, Push-Capability fehlt, falsche Bundle-ID in `GoogleService-Info.plist`, Benachrichtigungen in den iOS-Einstellungen aus, oder Test im Simulator. |
| `firebase deploy --only functions` schlägt fehl | Projekt nicht auf Blaze, benötigte APIs nicht aktiviert, Node-Version der CLI zu alt (Node 22 empfohlen) oder Region ungültig. |
| `xcodegen generate` erzeugt Build ohne GoogleService-Info.plist | Plist nach dem Generieren hinzugefügt. Plist einsetzen und `xcodegen generate` erneut ausführen. |
| Widget bleibt leer | iOS: App Group `group.de.ariendev.squadspot` in beiden Targets und dasselbe Team; Android: App einmal öffnen, Squad auswählen, Widget aktualisieren. |
| Funktionen bauen lokal nicht | Im Ordner `shared/firestore/functions` zuerst `npm ci` ausführen; Node 22 verwenden. |
| Web-App zeigt „Noch nicht mit Firebase verbunden“ | `apps/web/.env.local` fehlt oder enthält noch Platzhalter. `apiKey` und `appId` aus der Web-App-Konfiguration eintragen und den Dev-Server neu starten. |
| Web-App: `auth/operation-not-allowed` oder „Authentication ist nicht eingerichtet“ | E-Mail/Passwort unter Authentication → Sign-in method aktivieren bzw. in der Console unter Authentication → Erste Schritte starten. |
| Web-App: `auth/unauthorized-domain` | Die aufgerufene Domain unter Authentication → Settings → Authorized domains hinzufügen (z. B. eine eigene Hosting-Domain). |
| Web-App: „Keine Berechtigung“ bei Registrierung oder Squad-Aktion | Firestore-Regeln nicht deployt oder falsches Projekt. `cd shared/firestore && npx firebase deploy --only firestore:rules,firestore:indexes` ausführen; `npx firebase use` muss `squadspot-67` zeigen. |
| Web-Karte bleibt grau | Kacheln von OpenStreetMap sind blockiert (Proxy/Firewall) oder die Meldung „Noch keine Standorte sichtbar“ erscheint, weil Mitglieder nicht aktiv teilen. Beitritt in der App prüfen und Standort in der App erlauben. |
| Web-Hosting-Deploy schlägt fehl | `npx firebase login` im Ordner `apps/web` ausführen; Hosting muss im Projekt einmalig aktiviert sein (Console → Build → Hosting → Erste Schritte). Die Projekt-ID `squadspot-67` kommt aus `apps/web/.firebaserc`. |

Weitere Details: [README](../README.md) · [Architektur](ARCHITECTURE.md) · [Datenschutz & Berechtigungen](PRIVACY_AND_PERMISSIONS.md) · [Release-Checkliste](RELEASE_CHECKLIST.md) · [Firestore-Datenvertrag](../shared/firestore/SCHEMA.md).
