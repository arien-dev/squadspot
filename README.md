# SquadSpot

SquadSpot ist eine Live-Standort-App für Android, iOS und Web. Freunde teilen ihren Standort in **Squads** in Echtzeit und behalten ihn über Home-Screen- und Lock-Screen-Widgets im Blick. Alle Clients nutzen denselben Supabase-Datenvertrag, dieselben Row-Level-Security-Regeln und dieselben Design-Tokens. Live-Teilen mit Hintergrund-Updates geht in den nativen Apps; die Web-App zeigt die Karte, verwaltet Konten und Squads und erlaubt ein einmaliges Teilen des Standorts im Browser.

Das Backend läuft auf **Supabase im kostenlosen Tarif (Free)**, die Web-App wird kostenlos über **Cloudflare Pages** ausgeliefert – ohne Kreditkarte, ohne „Pay as you go“ und ohne Firebase.

- **Android:** Kotlin, Jetpack Compose, Material 3, Hilt, Coroutines/Flow, supabase-kt 3.0.3 (Auth/PostgREST/Realtime), Ktor, kotlinx.serialization, FusedLocation, Google Maps Compose, Jetpack Glance, DataStore.
- **iOS:** Swift 5.9+, SwiftUI, `@Observable`/MVVM, async/await, supabase-swift 2.56.0, MapKit, CoreLocation, WidgetKit, App Groups, XcodeGen (Xcode 16.3 oder neuer).
- **Web:** React 19, Vite, TypeScript, `@supabase/supabase-js`, Leaflet mit OpenStreetMap-Kacheln. Anmeldung (E-Mail/Passwort oder Google), Squad-Erstellung, Beitritt per Code, Passwort-Reset, Einstellungen, Impressum/Datenschutz und Live-Karte unter `apps/web`; Hosting kostenlos über Cloudflare Pages.
- **Backend:** Supabase (Postgres, Auth mit E-Mail/Passwort, Realtime). Eine SQL-Migration legt Tabellen, Trigger, Row-Level-Security-Regeln und RPCs an. Kein eigener Server, keine Edge Functions.
- **Design:** monochromes Swiss-/Brutalist-Layout mit zurückhaltendem Liquid Glass. Einziger Akzent ist der Live-Punkt (`#00C853` hell / `#00E676` dunkel).

## Funktionen

| Bereich | Android | iOS |
|---|---|---|
| Auth | E-Mail/Passwort, Registrierung, Passwort-Reset, deutsche Fehlermeldungen | E-Mail/Passwort, **Google-Anmeldung über Supabase**, Registrierung, Passwort-Reset, deutsche Fehlermeldungen |
| Karte | Google Maps, monochromer Stil, Initialen-Pins, Puls-Ring bei Update < 2 Min., Squad-Umschalter, Bottom-Sheet mit Mitgliedern, Distanz, Zeit, Akku | MapKit, gedämpfter Stil, Liquid-Glass-Pins, Puls-Ring bei Update < 2 Min., Squad-Picker, kollabierbares Members-Sheet |
| Squads | Erstellen (6-stelliger Code), Beitreten, Code teilen, Verlassen inkl. Owner-Übergabe | Erstellen, Beitreten, `ShareLink`, Verlassen inkl. Owner-Übergabe |
| Teilen | Ein-Tap-Pause, Live/Pausiert, 1-h-Timer, Präzise/Grob, Akku-Hinweis | Ein-Tap-Pause, Live/Pausiert, Timer (1 h, 4 h, bis morgen 09:00), Präzise/Grob, Datenschutz-Erklärung |
| Hintergrund | Foreground-Service `location` mit Pause-Aktion in der Notification, adaptive Intervalle | When-in-Use → Always, Significant-Change-Monitoring + adaptive Continuous-Updates |
| Widget | Jetpack Glance: bis 4 Mitglieder, Status-Punkt, Distanz, Update-Zeit, Refresh-Button, Deep Link als URI | WidgetKit: Small, Medium, `accessoryRectangular`; liest App-Group-Snapshot, Deep Link als URI |
| Hinweise | Lokale Benachrichtigungen (neues Mitglied, Standort veraltet), solange der Service/die App läuft; Deep Link | Lokale Benachrichtigungen, solange die App aktiv ist; Banner/Tap öffnet Squad, Widget-Refresh |
| Deep Link | `squadspot://squad/{squadId}` (Widget, Notification, externer Intent) | `squadspot://squad/{squadId}` (Widget, Benachrichtigung, URL-Scheme) |
| Icons | Adaptiv + monochrom + Legacy-PNGs, 512-px-Play-Icon | `AppIcon.appiconset` mit allen iPhone-Größen und 1024-px-Icon |

**Web (`apps/web`):** Deutsch und Englisch mit Sprachumschalter, echter Hell/Dunkel/System-Modus, Anmeldung per E-Mail/Passwort **oder Google (Supabase OAuth)**, Registrierung, Passwort-Reset; Squad erstellen, beitreten, umbenennen und verlassen; Live-Karte mit Profilbild-Pins (Fallback: Initialen), Status, Distanz und Akku; Mitgliederliste; Squad-Umschalter; Einstellungen (Profilbild wählen/entfernen, Anzeigename ändern, Konto löschen, Sprache, Design, „Made with <3 by arien-dev“); Impressum unter `/impressum` und Datenschutz unter `/datenschutz`; **Standort einmalig im Browser teilen** über die Browser-Standortabfrage (`publish_web_location`, 1 Stunde sichtbar). Danach steht bei dem Mitglied „Einmalig im Browser geteilt von …“. Die Standortabfrage startet direkt im Klick-Gestus (nötig für den Dialog in Safari auf iPadOS), erkennt eingebettete Vorschauen und Home-Screen-Apps und fällt bei einem Timeout auf eine gröbere Ortung zurück. Eigene Profilbilder werden in den Einstellungen quadratisch auf 256 px zugeschnitten, in Supabase Storage (`avatars`) gespeichert und in Karte, Mitgliederliste und Kopfzeile angezeigt. Live-Teilen mit Hintergrund-Updates bleibt der Android- und iOS-App vorbehalten.

## Projektstruktur

```text
squadspot/
├── README.md
├── LICENSE
├── .github/workflows/
│   ├── android-ci.yml        Unit-Tests + Debug-APK
│   ├── ios-ci.yml            Build ohne Signing (App + Widget)
│   ├── ios-ipa.yml           Unsigned IPA bauen und als Artifact hochladen
│   ├── web-ci.yml            Tests und Produktions-Build (Hosting: Cloudflare Pages)
│   ├── supabase-ci.yml       SQL-Tests (PGlite)
│   └── keepalive.yml         Täglicher Ping gegen das Pausieren des Free-Projekts
├── shared/
│   ├── supabase/
│   │   ├── migrations/0001_init.sql   Tabellen, Trigger, RLS, RPCs, Realtime
│   │   ├── SCHEMA.md                  Datenvertrag für alle Clients
│   │   └── tests/                     PGlite-Tests (110 Fälle)
│   └── design-tokens/tokens.json
├── docs/
│   ├── SUPABASE_SETUP.md     Einrichtung nur mit iPad/iPhone, kostenlos
│   ├── ARCHITECTURE.md
│   ├── PRIVACY_AND_PERMISSIONS.md
│   └── RELEASE_CHECKLIST.md
└── apps/
    ├── android/        Gradle-Projekt (Kotlin/Compose), Play-Icon unter play/
    ├── ios/            XcodeGen-Projekt (SwiftUI + WidgetKit + Assets.xcassets)
    └── web/            Vite/React/TypeScript (Cloudflare Pages)
```

Die komplette Einrichtung – auch **nur mit iPad/iPhone und ohne PC** – steht in [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md). Details zu Datenfluss, Realtime und Widget-Snapshots stehen in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Der Datenvertrag steht in [shared/supabase/SCHEMA.md](shared/supabase/SCHEMA.md).

## Voraussetzungen

- **Android:** JDK 17, Android SDK Platform 35 + Build-Tools, Android Studio Ladybug (oder neuer). Gradle Wrapper ist enthalten (Gradle 8.9, AGP 8.7.3, Kotlin 2.1.0).
- **iOS:** macOS mit Xcode 16.3 oder neuer (supabase-swift 2.56.0 verlangt Swift 6.1 Tools), [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`). Deployment-Target iOS 17.0.
- **Shared/SQL:** Node.js 22+ für die PGlite-Tests; kein Firebase CLI, kein Java, kein Docker nötig.
- **Web:** Node.js 22+.
- **Konten:** kostenloses Supabase-Konto und kostenloses Cloudflare-Konto für Cloudflare Pages (beide ohne Kreditkarte und ohne Zahlungsmittel).

## 1. Supabase einrichten (Kurzfassung)

Alle Schritte funktionieren im Browser (Safari auf iPad/iPhone). Ausführlich mit Screenshots-Pfaden, Testprotokoll und Fehlerbehebung: [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).

1. Auf [supabase.com/dashboard](https://supabase.com/dashboard) einloggen, **New project** anlegen (Name z. B. `squadspot`, Region `Central EU (Frankfurt)`, Datenbank-Passwort notieren).
2. **SQL Editor → New query**: den Inhalt von [`shared/supabase/migrations/0001_init.sql`](shared/supabase/migrations/0001_init.sql) einfügen und **Run** drücken. Die Migration ist wiederholbar und legt Tabellen, Trigger, RLS-Regeln, RPCs, die Realtime-Publikation und den öffentlichen Storage-Bucket `avatars` für Profilbilder samt Zugriffsregeln an.
3. **Authentication → Sign In / Providers → Email**: Anbieter aktivieren und **Confirm email ausschalten** (die Registrierung liefert dann sofort eine Sitzung). Optional **Google** aktivieren: In der Google Cloud Console einen OAuth-Client (Webanwendung) anlegen, als Authorized redirect URI `https://<project-ref>.supabase.co/auth/v1/callback` eintragen und Client-ID/Secret unter **Authentication → Sign In / Providers → Google** eintragen. Die Schritte stehen ausführlich in [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md). Für Passwort-Reset-Mails an Freunde ist eigener SMTP-Versand nötig (**Authentication → SMTP Settings**, z. B. Brevo/Resend mit kostenlosem Kontingent): Der eingebaute Test-Mailversand liefert nur an Team-Adressen des eigenen Supabase-Projekts. Die URL Configuration folgt in Schritt 7, sobald die Cloudflare-Adresse feststeht.
4. **Project Settings**: Unter **Data API** die `Project URL` und unter **API Keys** den **Publishable key** (`sb_publishable_...`) kopieren; in älteren Dashboards heißen beide Bereiche zusammen **API** und der Schlüssel **anon public** (`eyJ...`, funktioniert weiterhin als Fallback, wird aber Anfang 2027 abgekündigt). Beide Werte sind keine Geheimnisse im engeren Sinn; der Zugriff wird vollständig von den RLS-Regeln begrenzt. Den `service_role`-Key bzw. `sb_secret_...` niemals in Clients oder ins Repository legen.
5. Auf GitHub unter **Settings → Secrets and variables → Actions → Variables** zwei Repository-Variablen anlegen: `SUPABASE_URL` und `SUPABASE_ANON_KEY` (optional `MAPS_API_KEY` für Android Maps). Sie versorgen die Android-/iOS-Builds, die CI und den Keep-Alive-Ping.
6. **Cloudflare Pages** (kostenlos, keine Kreditkarte): Auf [dash.cloudflare.com](https://dash.cloudflare.com) anmelden, **Workers & Pages → Create → Pages → Connect to Git** und das Repository `squadspot` wählen. **Project name** z. B. `squadspot-max` (weltweit eindeutig; ergibt `https://<projektname>.pages.dev`), **Production branch** `main`, Framework preset `Vite`, **Root directory** `apps/web`, **Build command** `npm run build`, **Build output directory** `dist`. Unter **Environment variables** (Production) `VITE_SUPABASE_URL` (Project URL), `VITE_SUPABASE_ANON_KEY` (Publishable key) und `NODE_VERSION=22` eintragen → **Save and Deploy**. Jeder Push auf `main` veröffentlicht automatisch neu; nach Änderungen an den Variablen **Deployments → ⋯ → Retry deployment** tippen.
7. **Authentication → URL Configuration**: **Site URL** = `https://<projektname>.pages.dev/`, **Redirect URLs** = `https://<projektname>.pages.dev/**`, `squadspot://login-callback` (Google-Anmeldung der iOS-App) und ggf. `http://localhost:3000/**`. Passwort-Reset- und Google-Links öffnen dann die Web-App bzw. die iOS-App. Bei einer eigenen Domain diese hier zusätzlich eintragen.
8. Optional: **Database → Extensions → pg_cron** aktivieren und die Migration erneut ausführen, damit abgelaufene Standorte automatisch gelöscht werden. Sichtbarkeit und Sicherheit hängen nicht davon ab.
9. `.github/workflows/keepalive.yml` pingt die Datenbank einmal täglich, damit das Free-Projekt nicht nach 7 Tagen Inaktivität pausiert. Nach einem Pausieren im Dashboard einfach **Restore project** drücken.

**App-Konfiguration:**

- **Web:** `apps/web/.env.local` (Vorlage `.env.example`) mit `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY`; auf Cloudflare Pages kommen die Werte aus den Environment Variables des Pages-Projekts (nicht aus den GitHub-Variablen).
- **Android:** `SUPABASE_URL` und `SUPABASE_ANON_KEY` als Gradle-Property oder Umgebungsvariable setzen (Platzhalter sind eingebaut); in der CI kommen sie aus den Repository-Variablen.
- **iOS:** in `apps/ios/SquadSpot/Core/Config/SupabaseConfig.swift` die beiden Platzhalter ersetzen; in der CI werden sie aus den Repository-Variablen eingesetzt.

## 2. Shared: SQL-Tests

```bash
cd shared/supabase/tests
npm ci
npm test
```

Die Tests laufen mit PGlite (Postgres in WebAssembly) und einer kleinen Supabase-Shim (Rollen, `auth.users`, `auth.uid()`, Storage-Tabellen). 110 Fälle prüfen Profil-Trigger (inklusive Google-`full_name`/`name`), Grants, RLS-Sichtbarkeit (direkte Profilabfrage nur eigene Zeile; Mitgliederprofile über `get_squad_members` ohne E-Mail und Squad-IDs), Profilbild-Pfade und Storage-Zugriffsregeln (eigener Ordner, keine fremden Avatare auflistbar), Squad-RPCs, Standort-Veröffentlichung (inklusive Grob-Rundung, Pause, Timer, Ablauf, `source`), einmaliges Browser-Teilen (`publish_web_location`), Grenzen (30 Squads, 50 Mitglieder), Owner-Übergabe, Kontolöschung (auch mit vorhandenen Avatar-Objekten) und die Wiederholbarkeit der Migration.

## 3. Android bauen und installieren

```bash
cd apps/android

# Supabase-Werte bereitstellen (eine der beiden Varianten):
# a) in ~/.gradle/gradle.properties oder apps/android/gradle.properties:
#    SUPABASE_URL=https://dein-projekt.supabase.co
#    SUPABASE_ANON_KEY=dein_publishable_key   (oder Legacy anon key)
#    MAPS_API_KEY=dein_maps_key
# b) als Umgebungsvariablen:
export SUPABASE_URL=https://dein-projekt.supabase.co
export SUPABASE_ANON_KEY=dein_publishable_key
export MAPS_API_KEY=dein_maps_key

./gradlew testDebugUnitTest
./gradlew assembleDebug
```

Ohne Werte baut die App mit Platzhaltern; sie zeigt dann Fehlermeldungen beim Anmelden. Die Debug-APK liegt unter `apps/android/app/build/outputs/apk/debug/app-debug.apk`. Die CI lädt sie als Artifact `squadspot-android-debug` hoch.

**Sideloading:** APK auf das Smartphone kopieren, in der Dateien-App öffnen und „Installation aus dieser Quelle zulassen“ bestätigen. Beim ersten Start erscheinen die Berechtigungen in zwei Schritten: Standort (während der Nutzung) sowie optional Hintergrund-Standort und Benachrichtigungen. Der Standort-Service läuft als Foreground-Service mit permanenter, stiller Notification und Aktion „Pause“/„Fortsetzen“. Auf Samsung-Geräten sollte SquadSpot in den Akku-Einstellungen von der Optimierung ausgenommen werden.

**Widget:** Startbildschirm lange drücken → Widgets → SquadSpot. Das Widget zeigt bis zu vier Mitglieder, Status-Punkt, Distanz und Update-Zeit. Der Refresh-Button (↻) lädt neu; ein Tipp öffnet den Deep Link `squadspot://squad/{squadId}`. Icons liegen unter `app/src/main/res/mipmap-*`, das Play-Icon unter `apps/android/play/icon-512.png`.

**Release-Build:** Eigenen Keystore anlegen und `signingConfigs` lokal ergänzen (nicht einchecken, siehe `.gitignore`). `./gradlew bundleRelease` erzeugt ein App Bundle für Google Play.

## 4. iOS bauen und im Simulator/Gerät ausführen

Voraussetzung: macOS mit Xcode 16.3+, XcodeGen installiert. Das Xcode-Projekt ist nicht eingecheckt und wird aus `project.yml` generiert.

```bash
cd apps/ios
# In SquadSpot/Core/Config/SupabaseConfig.swift Project URL und Publishable key (oder Legacy anon key) eintragen
xcodegen generate
open SquadSpot.xcodeproj
```

1. In Xcode unter **Signing & Capabilities** für die Targets **SquadSpot** und **SquadSpotWidget** dasselbe Team wählen und die Bundle IDs prüfen (`de.ariendev.squadspot`, `de.ariendev.squadspot.widget`).
2. Prüfen, dass die App Group `group.de.ariendev.squadspot` in beiden Targets eingetragen ist.
3. Ein Scheme ist definiert (`SquadSpot`). Run-Ziel wählen und starten.
4. Build ohne Signing (wie in der CI):

   ```bash
   xcodebuild -project SquadSpot.xcodeproj -scheme SquadSpot \
     -configuration Debug -destination 'generic/platform=iOS Simulator' \
     -derivedDataPath build/DerivedData \
     CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
   ```

**Widget:** Startbildschirm bzw. Sperrbildschirm lange drücken → „Bearbeiten“/„Widgets“ → SquadSpot → Small, Medium oder „Rechteckig“ wählen. Die Extension liest den letzten Snapshot aus dem App Group Container; die App schreibt ihn nach jedem Upload, nach Einstellungsänderungen, Squad-Änderungen und lokalen Hinweisen. Der TimelineProvider aktualisiert spätestens nach 15 Minuten.

**Deep Link:** `xcrun simctl openurl booted "squadspot://squad/ABC123"` bzw. auf dem Gerät `squadspot://squad/ABC123` in Safari öffnen. Die Google-Anmeldung in der App kehrt über `squadspot://login-callback` zurück; diese Adresse muss in Supabase unter **Authentication → URL Configuration → Redirect URLs** stehen und der Google-Provider aktiviert sein.

**IPA aus GitHub Actions:** Der Workflow `ios-ipa.yml` baut bei Pushes auf `main` (und manuell) ein **unsigniertes** IPA und lädt es als Artifact `squadspot-ios-ipa-unsigned` hoch. Zum Installieren auf einem echten iPhone muss das IPA neu signiert werden (z. B. mit Xcode, AltStore oder Sideloadly).

> **Hinweis:** Remote-Push (APNs/FCM) ist bewusst entfernt. iOS zeigt lokale Hinweise, solange die App aktiv ist; Widgets aktualisieren sich im Rahmen des Widget-Zeitplans. Das Projektziel ist iOS 17.0.

## 5. Web-App bauen und starten

```bash
cd apps/web
npm ci
cp .env.example .env.local   # VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY eintragen
npm run dev                  # http://localhost:3000
```

Ohne `.env.local` zeigt die Web-App eine Einrichtungsseite. Registrierung, Anmeldung (E-Mail/Passwort oder Google), Passwort-Reset, Squad-Erstellung, Beitritt, Umbenennen und Verlassen laufen über Supabase Auth und die RPCs der Migration. Die Karte nutzt Leaflet mit OpenStreetMap-Kacheln (monochrom per CSS-Filter, kein zusätzlicher API-Key nötig). Die Web-App kann Standorte **einmalig im Browser** über `publish_web_location` veröffentlichen; dauerhafte Standort-Updates kommen nur aus den Apps. Die Standortabfrage startet synchron im Klick (iPadOS-Safari zeigt den Standortdialog nur für Anfragen im Nutzergestus), weist auf eingebettete Vorschauen und Home-Screen-Apps hin und wiederholt die Ortung bei einem Timeout mit geringerer Genauigkeit. Profilbilder werden in den Einstellungen gewählt, im Browser quadratisch auf 256 px JPEG zugeschnitten und in den öffentlichen Storage-Bucket `avatars` unter `<uid>/<uuid>.jpg` hochgeladen (max. 2 MB; Entfernen löscht die Datei). Sprache (Deutsch/Englisch) und Design (Hell/Dunkel/System) werden lokal gespeichert; die Routen `/impressum`, `/datenschutz` und `/settings` werden über `public/_redirects` auch bei direktem Aufruf von Cloudflare Pages ausgeliefert.

**Deployment:** Die Web-App wird von **Cloudflare Pages** über die Git-Integration gebaut und ausgeliefert. Jeder Push auf `main` (und „Retry deployment“ im Cloudflare-Dashboard) baut `apps/web` mit `npm run build` (Root `apps/web`, Ausgabe `dist`, `NODE_VERSION=22`) und veröffentlicht unter `https://<projektname>.pages.dev`. Die App nutzt absolute Asset-Pfade (`base: '/'`). `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` stehen im Pages-Projekt; Vite bettet sie beim Build ein, deshalb nach Änderungen neu deployen. `.github/workflows/web-ci.yml` prüft nur Tests und den Produktions-Build und deployt nicht.

## 6. CI/CD

| Workflow | Auslöser | Inhalt |
|---|---|---|
| `android-ci.yml` | Änderungen in `apps/android/**`, manuell | JDK 17, `./gradlew testDebugUnitTest assembleDebug` (20 Tests), Supabase-Werte aus Repository-Variablen, APK als Artifact |
| `ios-ci.yml` | Änderungen in `apps/ios/**`, manuell | XcodeGen, Supabase-Werte in `SupabaseConfig.swift`, `xcodebuild` ohne Signing auf `macos-latest` |
| `android-release.yml` | Neues veröffentlichtes Release, manuell, Änderungen an der Workflow-Datei auf `main` | Baut die Release-APK (Unit-Tests + `assembleRelease`) und hängt sie als `SquadSpot.<Tag>.apk` an das Release an (bei manuellem Lauf an das letzte Release) |
| `ios-ipa.yml` | Neues veröffentlichtes Release, Änderungen in `apps/ios/**` auf `main`, manuell | Baut ein unsigniertes IPA (Release-Archiv + `Payload`-ZIP); bei einem Release bzw. manuellen Lauf wird es als `SquadSpot.<Tag>.ipa` an das Release angehängt, bei normalen Pushes nur als Artifact `squadspot-ios-ipa-unsigned` |
| `web-ci.yml` | Änderungen in `apps/web/**`, manuell | Node 22, 25 Unit-Tests, TypeScript-Check, Vite-Produktions-Build als Artifact (kein Deploy; Hosting übernimmt Cloudflare Pages) |
| `supabase-ci.yml` | Änderungen in `shared/supabase/**` | Node 22, PGlite-SQL-Tests (110 Fälle) |
| `keepalive.yml` | täglich 04:23 UTC, manuell | Leichter Lese-Request auf `profiles`, damit das Free-Projekt aktiv bleibt |

Ein Release-Workflow läuft immer vom Commit des Tags. Neue Tags müssen deshalb auf einem Commit mit der aktuellen Workflow-Datei liegen, damit die APK/IPA angehängt wird.

Die CI nutzt ausschließlich Repository-Variablen; ohne `SUPABASE_URL`/`SUPABASE_ANON_KEY` bauen Android, iOS und Web mit Platzhaltern. Cloudflare Pages liest die Repository-Variablen nicht und braucht `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` und `NODE_VERSION=22` im Pages-Projekt. Der `service_role`-Key wird nirgends benötigt.

## 7. Design-Tokens

Alle Farben, Radien, Abstände, Typografie und Bewegungsgrößen stehen in [shared/design-tokens/tokens.json](shared/design-tokens/tokens.json). Android (`ui/theme/Theme.kt`), iOS (`Core/DesignSystem/DesignSystem.swift`) und Web (`apps/web/src/styles.css`) bilden diese Werte ab (inklusive hellem und dunklem Modus über Systemeinstellung). Glass-Flächen nutzen 72 % (hell) bzw. 65 % (dunkel) Surface-Deckkraft plus Blur, 1-px-Hairline-Border und 20-px-Kartenradius.

## 8. Tests und Grenzen

- **Getestet:** SQL-Migration mit PGlite (110 Fälle: Trigger inklusive Google-Namen, Grants, RLS, Profilbild-Pfade und Storage-Policies inklusive Schutz vor direktem SQL-Löschen, RPCs inklusive `get_squad_members` und `publish_web_location`, Grenzen, Owner-Übergabe, Kontolöschung, Idempotenz), Android-Unit-Tests (20 Fälle: Invite-Codes, Statuslogik, Mapper, Fehlerübersetzung, Formatierer) und Web-Unit-Tests (25 Fälle: Invite-Codes, Statusauflösung, Distanz, Formatierer, Supabase-Mapping, Fehlermeldungen, Standortfluss mit Gesture-Start, Timeout-Fallback, Watchdog und Umgebungserkennung) sowie TypeScript-Check und Vite-Produktions-Build mit absoluten Asset-Pfaden (`base: '/'`). Android wurde lokal mit 19 Tests und Debug-APK gebaut; die aktuellen 20 Tests, der Android-Build und der iOS-Build (ohne Signierung) laufen in der CI. Die Web-Ansichten (Anmeldung mit Google-Knopf, Sprach- und Design-Umschalter, `/impressum`, `/datenschutz`) wurden im Browser geprüft; zusätzlich wurden das einmalige Standortteilen (Erlauben, Ablehnen mit iPad-Hinweis, Timeout-Fallback, eingebettete Vorschau, Home-Screen-Watchdog) und Profilbilder (Hochladen, Anzeige in Kopfzeile, Mitgliederliste und Karten-Pin, Entfernen) mit gemocktem Supabase-Backend im Browser durchgespielt. Der iOS-IPA-Workflow und die Google-Anmeldung in der iOS-App konnten hier nicht ausgeführt werden (kein macOS/Xcode, kein Supabase-Projekt).
- **Nicht geprüft:** UI-/Instrumentationstests, iOS-Unit-/UI-Tests, Web-E2E-Tests gegen ein echtes Supabase-Projekt und echte Geräte-/Emulator-Läufe (insbesondere der Standortdialog auf einem echten iPad mit Safari). Ein Live-Test gegen ein echtes Supabase-Projekt und ein Live-Deploy auf Cloudflare Pages sind hier nicht möglich, weil kein Supabase- bzw. Cloudflare-Login und keine Geräte vorliegen; die Einrichtung und das Testprotokoll stehen in [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).
- **Web:** Kein dauerhaftes Standort-Tracking im Browser. Nur wenn du „Standort einmalig teilen“ antippst, fragt der Browser einmal nach dem Standort und sendet einen einzelnen Fix. Profilbilder liegen im öffentlichen Storage-Bucket `avatars` und sind über eine nicht erratbare UUID-URL abrufbar; Auflisten ist nur im eigenen Ordner erlaubt (Details in [docs/PRIVACY_AND_PERMISSIONS.md](docs/PRIVACY_AND_PERMISSIONS.md)). Die Karte nutzt OpenStreetMap-Kacheln über Leaflet (Daten gehen an openstreetmap.org).
- **Kein Remote-Push:** FCM und APNs sind entfernt. Android zeigt lokale Hinweise, solange der Foreground-Service bzw. die App läuft; iOS zeigt lokale Hinweise nur bei aktiver App. Widgets funktionieren unabhängig davon. Echtes Hintergrund-Push würde einen kostenpflichtigen Apple-Developer-Account und einen Push-Dienst voraussetzen.
- **Passwort-Reset:** Der integrierte Test-Mailversand von Supabase liefert nur an Team-Adressen des eigenen Projekts; für Passwort-Reset-Mails an andere Nutzer muss unter **Authentication → SMTP Settings** ein eigener SMTP-Anbieter mit kostenlosem Kontingent hinterlegt werden (z. B. Brevo oder Resend).
- **Free-Tarif:** Keine Kreditkarte, kein automatisches Kostenrisiko. Supabase pausiert Projekte nach 7 Tagen ohne Datenbankanfrage; `keepalive.yml` verhindert das, und im Dashboard lässt sich ein pausiertes Projekt kostenlos wiederherstellen. Free-Projekte haben keine Backups. Cloudflare Pages hostet die Web-App kostenlos (500 Builds pro Monat, unbegrenzte Bandbreite für statische Dateien).
- **Invite-Codes:** 36^6 Kombinationen; der Beitritt läuft über die RPC `join_squad` (Codes sind nicht auflistbar). Vor einem öffentlichen Produktionsstart die Rate-Limits von Supabase Auth prüfen und bei Bedarf verschärfen.

Weitere Dokumente: [Supabase einrichten (iPad/iPhone)](docs/SUPABASE_SETUP.md) · [Architektur](docs/ARCHITECTURE.md) · [Datenschutz & Berechtigungen](docs/PRIVACY_AND_PERMISSIONS.md) · [Release-Checkliste](docs/RELEASE_CHECKLIST.md) · [Datenvertrag](shared/supabase/SCHEMA.md)
