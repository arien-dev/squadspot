# SquadSpot

SquadSpot ist eine Live-Standort-App für Android, iOS und Web. Freunde teilen ihren Standort in **Squads** in Echtzeit und behalten ihn über Home-Screen- und Lock-Screen-Widgets im Blick. Alle Clients nutzen denselben Firestore-Datenvertrag, dieselben Security Rules und dieselben Design-Tokens. Standort teilen geht nur in den nativen Apps; die Web-App zeigt die Karte und verwaltet Konten und Squads.

- **Android:** Kotlin, Jetpack Compose, Material 3, Hilt, Coroutines/Flow, Firebase Auth/Firestore/FCM, FusedLocation, Google Maps Compose, Jetpack Glance, DataStore.
- **iOS:** Swift 5.9+, SwiftUI, `@Observable`/MVVM, async/await, Firebase SPM, MapKit, CoreLocation, WidgetKit, App Groups, XcodeGen.
- **Web:** React 19, Vite, TypeScript, Firebase JS SDK (Auth/Firestore), Leaflet mit OpenStreetMap-Kacheln. Anmeldung, Squad-Erstellung, Beitritt per Code und Live-Karte unter `apps/web`; Standort teilen geht nur in den Apps.
- **Backend:** Firestore mit strikten Security Rules, Cloud Functions (TypeScript) als FCM-Sender für Push; Regeln und Funktionen werden automatisiert getestet.
- **Design:** monochromes Swiss-/Brutalist-Layout mit zurückhaltendem Liquid Glass. Einziger Akzent ist der Live-Punkt (`#00C853` hell / `#00E676` dunkel).

## Funktionen

| Bereich | Android | iOS |
|---|---|---|
| Auth | E-Mail/Passwort, Registrierung, Passwort-Reset, deutsche Fehlermeldungen | E-Mail/Passwort, Registrierung, Passwort-Reset, deutsche Fehlermeldungen |
| Karte | Google Maps, monochromer Stil, Initialen-Pins, Puls-Ring bei Update < 2 Min., Squad-Umschalter, Bottom-Sheet mit Mitgliedern, Distanz, Zeit, Akku | MapKit, gedämpfter Stil, Liquid-Glass-Pins, Puls-Ring bei Update < 2 Min., Squad-Picker, kollabierbares Members-Sheet |
| Squads | Erstellen (6-stelliger Code), Beitreten, Code teilen, Verlassen inkl. Owner-Übergabe | Erstellen, Beitreten, `ShareLink`, Verlassen inkl. Owner-Übergabe |
| Teilen | Ein-Tap-Pause, Live/Pausiert, 1-h-Timer, Präzise/Grob, Akku-Hinweis | Ein-Tap-Pause, Live/Pausiert, Timer (1 h, 4 h, bis morgen 09:00), Präzise/Grob, Datenschutz-Erklärung |
| Hintergrund | Foreground-Service `location` mit Pause-Aktion in der Notification, adaptive Intervalle | When-in-Use → Always, Significant-Change-Monitoring + adaptive Continuous-Updates |
| Widget | Jetpack Glance: bis 4 Mitglieder, Status-Punkt, Distanz, Update-Zeit, Refresh-Button, Deep Link als URI | WidgetKit: Small, Medium, `accessoryRectangular`; liest App-Group-Snapshot, Deep Link als URI |
| Push (FCM) | Token-Sync nach Login, Kanal `squadspot_updates`, System- und lokale Benachrichtigungen, Deep Link | APNs-Registrierung bei jedem Start mit Anmeldung, Banner im Vordergrund, Tap öffnet Squad, Widget-Refresh |
| Deep Link | `squadspot://squad/{squadId}` (Widget, Notification, externer Intent) | `squadspot://squad/{squadId}` (Widget, Benachrichtigung, URL-Scheme) |
| Icons | Adaptiv + monochrom + Legacy-PNGs, 512-px-Play-Icon | `AppIcon.appiconset` mit allen iPhone-Größen und 1024-px-Icon |

**Web (`apps/web`):** Registrierung, Anmeldung und Passwort-Reset per E-Mail/Passwort; Squad erstellen oder mit Invite-Code beitreten; Live-Karte mit Initialen-Pins, Status, Distanz und Akku; Mitgliederliste; Squad-Umschalter. Die Web-App liest Standorte nur und schreibt keine `locations`-Dokumente und keine FCM-Tokens. Der Browser fragt nie nach dem Standort – **Standort teilen geht nur in der Android- und iOS-App**.

## Projektstruktur

```text
squadspot/
├── README.md
├── LICENSE
├── .gitignore
├── .github/workflows/
│   ├── android-ci.yml
│   ├── ios-ci.yml
│   ├── web-ci.yml
│   └── firestore-rules-ci.yml
├── shared/
│   ├── firestore/
│   │   ├── .firebaserc    Projekt-ID squadspot-67
│   │   ├── firestore.rules
│   │   ├── firestore.indexes.json
│   │   ├── SCHEMA.md
│   │   ├── firebase.json
│   │   ├── package.json
│   │   ├── tests/rules.test.mjs
│   │   └── functions/        Cloud Functions (TypeScript): FCM-Sender
│   └── design-tokens/tokens.json
├── docs/
│   ├── FIREBASE_SETUP.md
│   ├── ARCHITECTURE.md
│   ├── PRIVACY_AND_PERMISSIONS.md
│   └── RELEASE_CHECKLIST.md
└── apps/
    ├── android/        Gradle-Projekt (Kotlin/Compose), Play-Icon unter play/
    ├── ios/            XcodeGen-Projekt (SwiftUI + WidgetKit + Assets.xcassets)
    └── web/            Vite/React/TypeScript, Hosting-Konfiguration (firebase.json, .firebaserc)
```

Die komplette Firebase-Einrichtung (mit Erklärung der Dienste, APNs, Maps-Key und Functions-Deployment) steht in [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md). Details zu Datenfluss, Pause-Verhalten und Widget-Snapshots stehen in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Der Firestore-Datenvertrag steht in [shared/firestore/SCHEMA.md](shared/firestore/SCHEMA.md).

## Voraussetzungen

- **Android:** JDK 17, Android SDK Platform 35 + Build-Tools, Android Studio Ladybug (oder neuer). Gradle Wrapper ist enthalten (Gradle 8.9, AGP 8.7.3).
- **iOS:** macOS mit Xcode 15.4 oder neuer, [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`). Deployment-Target iOS 17.0.
- **Shared/Rules:** Node.js 20+, JDK 17 für den Firestore-Emulator. Firebase CLI wird über die Dev-Dependency (`npx firebase`) genutzt.
- **Konto:** Firebase-Projekt (Blaze- oder Spark-Tarif; TTL-Policy benötigt ein Google-Cloud-Projekt mit Abrechnung).

## 1. Firebase einrichten

Die ausführliche Anleitung mit Erklärung aller Dienste, Testprotokoll und Fehlerbehebung steht in [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md). Das Repository ist auf die Projekt-ID **`squadspot-67`** voreingestellt (`shared/firestore/.firebaserc` und `apps/web/.firebaserc`); die CLI-Befehle nutzen sie automatisch. Kurzfassung:

1. Projekt in der [Firebase Console](https://console.firebase.google.com/) anlegen; für Cloud Functions, Cloud Scheduler und TTL den Tarif **Blaze** aktivieren.
2. **Authentication → E-Mail/Passwort** aktivieren und **Firestore Database** im Produktionsmodus anlegen (Region passend zu den Nutzern, z. B. `europe-west3`; später nicht änderbar).
3. Rules, Indexe und Cloud Functions deployen (aus `shared/firestore`):

   ```bash
   npx firebase login
   npx firebase deploy --only firestore:rules,firestore:indexes,functions --project <PROJECT_ID>
   ```

   Die Rules verbieten standardmäßig alles; `firestore.indexes.json` ist absichtlich leer, weil alle Client-Zugriffe über Dokument-IDs laufen. Die Funktionen (`notifySquadMemberJoined`, `cleanupSquadAlertState`, `notifyStaleLocations`, `sendSquadInvite`) senden Push-Nachrichten und stehen in `shared/firestore/functions`.

4. **TTL-Policy für `locations.expiresAt` aktivieren** (einmalig, benötigt `gcloud`):

   ```bash
   gcloud firestore fields ttls update expiresAt \
     --collection-group=locations \
     --enable-ttl \
     --project=<PROJECT_ID>
   ```

   Die Rules machen abgelaufene Standorte sofort unsichtbar; der TTL-Job löscht die Dokumente danach innerhalb von etwa 24 Stunden.

5. **Android-App registrieren:** Paketname `de.ariendev.squadspot`. Die heruntergeladene `google-services.json` nach `apps/android/app/google-services.json` legen (wird von Git ignoriert). „Maps SDK for Android“ in der Google Cloud Console aktivieren und einen auf Paket + SHA-1 eingeschränkten API-Key als `MAPS_API_KEY` bereitstellen (nicht einchecken).
6. **iOS-App registrieren:** Bundle ID `de.ariendev.squadspot`. `GoogleService-Info.plist` nach `apps/ios/SquadSpot/GoogleService-Info.plist` legen (wird von Git ignoriert) und **vor** `xcodegen generate` einsetzen. Die Widget-Extension (`de.ariendev.squadspot.widget`) nutzt kein Firebase, braucht aber dieselbe App Group.
7. **Web-App registrieren:** In Firebase unter **Deine Apps → App hinzufügen → Web** die App „SquadSpot Web“ anlegen und `apiKey` sowie `appId` in `apps/web/.env.local` eintragen (Vorlage: `apps/web/.env.example`; wird von Git ignoriert). Optional Hosting deployen: `cd apps/web && npx firebase deploy --only hosting`. Details in Abschnitt 5 und in [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md).
8. **APNs für Push:** In Apple Developer einen APNs-Key erstellen und in Firebase unter **Project settings → Cloud Messaging → Apple app configuration → APNs Authentication Key** hochladen. Im Developer-Portal für App und Widget die App Group `group.de.ariendev.squadspot` anlegen; für die App außerdem die Capability „Push Notifications“.
9. Mit zwei Konten testen (Squad beitreten → Push, Karte, Widget, Deep Link, Pause/Timer). Das vollständige Testprotokoll steht in [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md).

> **Hinweis zu `firebase.json`:** Die Datei liegt in `shared/firestore/` und wird mit `--config` bzw. `cd shared/firestore` verwendet. So bleiben Rules, Funktionen, Tests und Emulator-Konfiguration an einem Ort.

## 2. Shared: Rules testen

```bash
cd shared/firestore
npm ci
npx firebase emulators:exec --config firebase.json --project demo-squadspot --only firestore "npm test"
```

Der Emulator startet auf `127.0.0.1:8080` ohne UI. Die Suite deckt ab: Auth-Pflicht, Profil-Validierung, Squad-Erstellung/Beitritt/Verlassen, Owner-Übergabe, Standort-Validierung, Pause- und Timer-Sichtbarkeit, Präzisionsregeln und Cross-User-Zugriffe.

**Cloud Functions (FCM-Sender):**

```bash
cd shared/firestore/functions
npm ci
npm test
```

Der Build kompiliert TypeScript und führt 9 Unit-Tests für Nachrichtenaufbau, Stale-Erkennung und Token-Handling aus. Deployment: `cd shared/firestore && npx firebase deploy --only functions --project <PROJECT_ID>`.

## 3. Android bauen und installieren

```bash
cd apps/android

# Google Maps Key bereitstellen (eine der beiden Varianten)
# a) in ~/.gradle/gradle.properties oder apps/android/gradle.properties:
#    MAPS_API_KEY=DEIN_KEY
# b) als Umgebungsvariable:
export MAPS_API_KEY=DEIN_KEY

./gradlew testDebugUnitTest
./gradlew assembleDebug
```

Die Debug-APK liegt unter `apps/android/app/build/outputs/apk/debug/app-debug.apk`.

**Sideloading (z. B. auf Samsung-Geräten):**

```bash
adb install -r apps/android/app/build/outputs/apk/debug/app-debug.apk
```

Alternativ die APK auf das Smartphone kopieren, in der Dateien-App öffnen und „Installation aus dieser Quelle zulassen“ bestätigen. Beim ersten Start erscheinen die Berechtigungen in zwei Schritten: Standort (während der Nutzung) sowie optional Hintergrund-Standort und Benachrichtigungen. Der Standort-Service läuft als Foreground-Service mit permanenter, stiller Notification und Aktion „Pause“/„Fortsetzen“. Auf Samsung-Geräten sollte SquadSpot in den Akku-Einstellungen von der Optimierung ausgenommen werden, damit Widget und Standort im Hintergrund zuverlässig aktualisieren.

**Widget:** Startbildschirm lange drücken → Widgets → SquadSpot → Widget platzieren. Das Widget zeigt bis zu vier Mitglieder, einen Status-Punkt (grün = live, grau = alt, blass = pausiert), Distanz und letzten Update-Zeitpunkt. Der Refresh-Button (↻) im Widget lädt neu; ein Tipp auf das Widget öffnet den Deep Link `squadspot://squad/{squadId}` und wählt das Squad auf der Karte. Die App-Icons liegen als adaptive Icons (inklusive monochromer Variante für Themed Icons) und Legacy-PNGs unter `app/src/main/res/mipmap-*`; das 512-px-Play-Icon unter `apps/android/play/icon-512.png`.

**Release-Build:** Eigenen Keystore anlegen und `signingConfigs` lokal ergänzen (nicht einchecken, siehe `.gitignore`). `./gradlew bundleRelease` erzeugt ein App Bundle für Google Play.

## 4. iOS bauen und im Simulator/Gerät ausführen

Voraussetzung: XcodeGen installiert. Das Xcode-Projekt ist nicht eingecheckt und wird aus `project.yml` generiert.

```bash
cd apps/ios
# Echte GoogleService-Info.plist nach SquadSpot/GoogleService-Info.plist legen
# (nicht einchecken; sie muss vor xcodegen generate vorhanden sein)
xcodegen generate
open SquadSpot.xcodeproj
```

1. In Xcode unter **Signing & Capabilities** für die Targets **SquadSpot** und **SquadSpotWidget** dasselbe Team wählen und die Bundle IDs prüfen (`de.ariendev.squadspot`, `de.ariendev.squadspot.widget`).
2. Prüfen, dass die App Group `group.de.ariendev.squadspot` in beiden Targets eingetragen ist und das App-Target „Push Notifications“ enthält. Ggf. im Apple Developer Portal anlegen und in Xcode neu laden.
3. Ein Scheme ist bereits definiert (`SquadSpot`). Run-Ziel wählen und starten.
4. Für einen **echten Build ohne Signing** (z. B. in CI):

   ```bash
   xcodebuild -project SquadSpot.xcodeproj -scheme SquadSpot \
     -configuration Debug -destination 'generic/platform=iOS Simulator' \
     -derivedDataPath build/DerivedData \
     CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
   ```

**Widget hinzufügen:** Startbildschirm bzw. Sperrbildschirm lange drücken → „Bearbeiten“/„Widgets“ → SquadSpot → Small, Medium oder „Rechteckig“ (Sperrbildschirm) wählen. Die Extension liest den letzten Snapshot aus dem App Group Container. Die App schreibt den Snapshot nach jedem Upload, nach Einstellungsänderungen und beim Senden/Empfangen von Pushes. Der TimelineProvider aktualisiert spätestens nach 15 Minuten.

**App-Icon:** Der Asset-Katalog `SquadSpot/Assets.xcassets` enthält `AppIcon.appiconset` (alle iPhone-Größen plus 1024-px-Icon) und `LaunchBackground.colorset` für den Startbildschirm. In `project.yml` ist `ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon` gesetzt.

**Deep Link testen:** `xcrun simctl openurl booted "squadspot://squad/ABC123"` bzw. auf dem Gerät `squadspot://squad/ABC123` im Safari öffnen; auf Android `adb shell am start -a android.intent.action.VIEW -d "squadspot://squad/ABC123"`. Die App wechselt zur Karte und wählt den Squad, sobald er geladen ist.

> **Hinweis:** Das Projektziel ist iOS 17.0, damit `@Observable`, SwiftUI `Map` und WidgetKit-APIs ohne Verfügbarkeitsprüfungen nutzbar sind.

## 5. Web-App bauen und starten

```bash
cd apps/web
npm ci
cp .env.example .env.local   # apiKey und appId aus der Firebase Console eintragen
npm run dev                  # http://localhost:3000
```

Ohne `.env.local` zeigt die Web-App eine Einrichtungsseite mit den zwei fehlenden Werten aus der Firebase Console. Registrierung, Anmeldung, Passwort-Reset, Squad-Erstellung und Beitritt per Code nutzen dieselben Firestore-Regeln wie die Apps. Die Karte nutzt Leaflet mit OpenStreetMap-Kacheln (monochrom per CSS-Filter, kein zusätzlicher API-Key nötig). Die Web-App schreibt nur `users/{uid}` (bei Registrierung bzw. falls das Profil fehlt) sowie Squad-Dokumente beim Erstellen/Beitreten; Standorte liest sie ausschließlich. **Standort teilen geht nur in den Apps.**

Deployment zu Firebase Hosting (Projekt `squadspot-67`):

```bash
cd apps/web
npx firebase login
npx firebase deploy --only hosting
```

Voraussetzungen im Firebase-Projekt: E-Mail/Passwort unter Authentication aktiviert und Firestore-Regeln deployt. `localhost` und `squadspot-67.web.app` sind als autorisierte Domains automatisch erlaubt; eigene Domains unter Authentication → Settings → Authorized domains ergänzen.

## 6. CI/CD

| Workflow | Auslöser | Inhalt |
|---|---|---|
| `android-ci.yml` | Änderungen in `apps/android/**` | JDK 17, Platzhalter-`google-services.json`, `./gradlew testDebugUnitTest assembleDebug`, APK als Artifact |
| `ios-ci.yml` | Änderungen in `apps/ios/**` | XcodeGen, `xcodebuild -resolvePackageDependencies`, Build ohne Signing auf `macos-latest` |
| `web-ci.yml` | Änderungen in `apps/web/**` | Node 22, `npm ci`, 15 Unit-Tests, TypeScript-Check und Vite-Produktions-Build, `dist` als Artifact |
| `firestore-rules-ci.yml` | Änderungen in `shared/firestore/**` | Rules-Emulator-Tests (20 Fälle) sowie Cloud-Functions-Build und 9 Unit-Tests (Node 22) |

Die CI nutzt ausschließlich Platzhalter-Konfigurationen. Für echte Builds müssen `google-services.json`, `GoogleService-Info.plist`, Maps-Key und Signing lokal bzw. über GitHub-Secrets bereitgestellt werden. Der iOS-Workflow baut App und Widget ohne Signing; Compilerfehler erscheinen als Annotation am Workflow-Lauf.

## 7. Design-Tokens

Alle Farben, Radien, Abstände, Typografie und Bewegungsgrößen stehen in [shared/design-tokens/tokens.json](shared/design-tokens/tokens.json). Android (`ui/theme/Theme.kt`), iOS (`Core/DesignSystem/DesignSystem.swift`) und Web (`apps/web/src/styles.css`) bilden diese Werte ab (inklusive hellem und dunklem Modus über Systemeinstellung). Glass-Flächen nutzen 72 % (hell) bzw. 65 % (dunkel) Surface-Deckkraft plus Blur, 1-px-Hairline-Border und 20-px-Kartenradius.

## 8. Tests und Grenzen

- **Getestet:** Firestore-Security-Rules im Emulator (20 Fälle), Cloud Functions (TypeScript-Build und 9 Unit-Tests), Android-Unit-Tests (8 Fälle: Invite-Codes, Initialen, Präzisions-Rundung, Statusauflösung, Distanz, Formatierer), Android-Debug-Build inklusive KSP/Hilt und Compose-Kompilierung (lokal und in der CI), iOS-Build ohne Signing für App + Widget inklusive AppIcon-Asset-Katalog im GitHub-Actions-Workflow `ios-ci.yml`, Web-Unit-Tests (15 Fälle: Invite-Codes, Statusauflösung, Distanz, Formatierer, Firestore-Mapping, Fehlermeldungen) sowie TypeScript-Check und Vite-Produktions-Build.
- **Nicht geprüft:** UI-/Instrumentationstests, iOS-Unit-/UI-Tests, Web-E2E-Tests gegen ein echtes Firebase-Projekt und echte Geräte-/Emulator-Läufe. Ein Live-Test gegen das Firebase-Projekt `squadspot-67` (Push-Zustellung über FCM/APNs, Karte mit echtem Maps-Key, Web-Anmeldung und Firestore) ist hier nicht möglich, weil keine Zugangsdaten, kein Firebase-Login und keine Geräte vorliegen; das Testprotokoll steht in [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md).
- **Web:** Kein Standort-Tracking und kein FCM-Token im Browser; die Karte nutzt OpenStreetMap-Kacheln über Leaflet (Daten gehen an openstreetmap.org). Firebase Cloud-Side (Auth, Firestore-Regeln, Functions, Hosting) muss einmalig mit deinem Google-Konto eingerichtet und deployt werden.
- **Push-Backend:** Cloud Functions in `shared/firestore/functions` (`notifySquadMemberJoined`, `cleanupSquadAlertState`, `notifyStaleLocations`, `sendSquadInvite`), siehe [shared/firestore/SCHEMA.md](shared/firestore/SCHEMA.md). Der Callable-Endpunkt `sendSquadInvite` ist noch nicht an eine App-Oberfläche angebunden; Einladungen teilen die Clients weiterhin als Code und Deep Link.
- **Invite-Codes:** 36^6 Kombinationen ohne serverseitige Ratenbegrenzung. Vor einem öffentlichen Produktionsstart App Check aktivieren; der Beitritt läuft weiterhin direkt über Invite-Code und Rules (siehe `SCHEMA.md`).

Weitere Dokumente: [Firebase einrichten](docs/FIREBASE_SETUP.md) · [Architektur](docs/ARCHITECTURE.md) · [Datenschutz & Berechtigungen](docs/PRIVACY_AND_PERMISSIONS.md) · [Release-Checkliste](docs/RELEASE_CHECKLIST.md).
