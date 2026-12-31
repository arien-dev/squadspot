# SquadSpot — Architektur

SquadSpot ist ein Monorepo mit zwei nativen Clients, einer Web-App und einem gemeinsamen Backend-Vertrag. Es gibt keinen eigenen Anwendungsserver: Firestore ist die einzige Datenquelle, Firebase Auth die einzige Identität, FCM der Transportweg für Hinweise. Die Security Rules sind die Vertrauensgrenze. Push-Nachrichten sendet ein kleiner Cloud-Functions-Dienst (TypeScript) im Ordner `shared/firestore/functions`.

## Überblick

```text
┌──────────────────────┐        ┌──────────────────────┐
│  Android (Kotlin)    │        │  iOS (SwiftUI)       │
│  Compose · Hilt      │        │  @Observable · MVVM  │
│  FusedLocation       │        │  CoreLocation        │
│  Glance Widget       │        │  WidgetKit Extension │
└──────────┬───────────┘        └──────────┬───────────┘
           │  Firebase SDK                 │  Firebase SDK / SPM
           ▼                               ▼
┌───────────────────────────────────────────────────────┐
│ Firestore: users/{uid} · squads/{squadId} · locations/{uid}
│ Auth (E-Mail/Passwort) · FCM (Token-Registrierung)    │
│ Security Rules (shared/firestore/firestore.rules)     │
└──────────────────────────┬────────────────────────────┘
                           │ Admin SDK
              ┌────────────▼────────────────────────────┐
              │ Cloud Functions (shared/firestore/functions)
              │ notifySquadMemberJoined · notifyStaleLocations
              │ cleanupSquadAlertState · sendSquadInvite
              └─────────────────────────────────────────┘
```

Die **Web-App** (`apps/web`, React/Vite/TypeScript) nutzt dasselbe Firestore-/Auth-Backend über das Firebase JS SDK und wird optional über Firebase Hosting (`apps/web/firebase.json`) ausgeliefert. Sie liest Profile, Squads und Standorte, schreibt aber keine Standorte und keine FCM-Tokens.

## Entscheidungen mit Tragweite

### Squad-ID = Invite-Code

Ein Squad wird unter `squads/{squadId}` gespeichert, wobei `squadId == inviteCode` gilt (`^[A-Z0-9]{6}$`). Wer den Code kennt, kennt damit die Dokument-ID und kann genau dieses eine Dokument lesen und sich selbst eintragen. Dadurch braucht kein Client eine Listenabfrage; die Rules können jeden Zugriff gegen ein einzelnes Dokument und den Batch-Endzustand prüfen. Der Preis: Codes sind zugleich Zugangsschlüssel mit begrenzter Entropie (36^6 ≈ 2,18 Mrd.) und ohne eingebaute Ratenbegrenzung. Vor öffentlichem Start sollte App Check oder ein Callable-Function-Join dazukommen.

### Keine Sammlungsabfragen

Beide Clients beobachten ausschließlich Dokumente, deren IDs sie kennen: das eigene Profil, Squads aus `activeSquadIds`, Mitgliedsprofile und deren Standorte. Firestore-Listener halten diese Daten live. Die Security Rules verbieten `list` auf allen drei Collections.

### Atomare Squad-Übergänge

Erstellen, Beitreten und Verlassen schreiben Squad und `users/{uid}.activeSquadIds` in einem Batch. Die Rules stellen mit `getAfter()` sicher, dass ein Nutzer pro Schreibvorgang höchstens ein Squad ergänzt und dass dieses Squad ihn danach als Mitglied führt. Dadurch kann niemand fremde Squads in seine `activeSquadIds` aufnehmen, um deren Standorte zu lesen.

### Pause löscht das Standort-Dokument

Pausieren (Live → Pausiert, Timer-Start, „Alle teilen stoppen“) entfernt `locations/{uid}` sofort und stoppt alle Standort-Updates. Zusätzlich verweigern die Rules jedem anderen Nutzer das Lesen, solange das Profil pausiert ist oder der Timer läuft. Es reicht also nie, sich nur auf die Löschung zu verlassen; und es bleibt nie ein sichtbarer Standort zurück, wenn ein Client im Hintergrund nicht löschen kann.

Ein abgelaufener Timer setzt das Teilen automatisch wieder auf live: Der Client wartet bis `sharingPausedUntil`, startet die Standort-Pipeline neu und schreibt beim nächsten frischen Fix. Solange kein frischer Fix vorliegt, bleibt das Dokument gelöscht.

### Grundeinstellung „niemand sieht etwas“

Ohne Squad (`activeSquadIds` leer) wird weder getrackt noch ein Standort geschrieben, und ein vorhandenes Dokument wird gelöscht. Die Rules erzwingen dasselbe, weil `locations.squadIds` exakt `users.activeSquadIds` entsprechen muss und eine Überschneidung mit dem Leser nötig ist.

## Datenfluss

### Standort schreiben

1. **Permission:** Android fragt erst Vordergrund-Standort ab, danach Hintergrund-Standort und Benachrichtigungen jeweils über eine erklärende UI. iOS fragt `WhenInUse` ab und führt danach ein explizites Upgrade auf `Always` durch; eine Verweigerung wird mit einem Hinweis auf die Systemeinstellungen abgefedert.
2. **Bewegung erkennen:** Android vergleicht Geschwindigkeit (> 1,2 m/s) und Bewegung (≥ 25 m) im Foreground-Service. iOS macht dasselbe im `CLLocationManagerDelegate`.
3. **Adaptive Intervalle:**

   | Zustand | Android (`LocationRequest`) | iOS (`CLLocationManager`) |
   |---|---|---|
   | Bewegung | `PRIORITY_HIGH_ACCURACY`, 10 s, 15 m Mindestdistanz, max. Verzögerung 15 s | `kCLLocationAccuracyBest`, `distanceFilter = 15`; zusätzlich Significant-Change-Monitoring |
   | Stillstand | `PRIORITY_BALANCED_POWER_ACCURACY`, 120 s, 100 m, max. Verzögerung 240 s | `kCLLocationAccuracyHundredMeters`, `distanceFilter = 100` |
   | Pause / kein Squad | Updates entfernt, Dokument gelöscht, Service bleibt für Timer/Squad-Beitritt bereit | Alle Updates gestoppt (inkl. Significant-Change), Dokument gelöscht |

   Nach 5 Minuten ohne Bewegung fällt der Client in den Stillstandsmodus zurück.
4. **Aufbereitung:** Beide Clients runden bei `sharingPrecision == "coarse"` Breiten- und Längengrad auf zwei Nachkommastellen, bevor irgendetwas geschrieben wird. `accuracyMeters`, `speedMps`, `heading`, `batteryLevel` und `isCharging` werden mitgeführt. `expiresAt` liegt 24 Stunden in der Zukunft. `updatedAt` setzt der Server (`serverTimestamp`).
5. **Schreiben:** `locations/{uid}` wird mit `set` geschrieben. Ein Firestore-Listener aktualisiert die Karte der anderen Mitglieder.

### Standort lesen und darstellen

Die Rules geben `locations/{uid}` nur frei, wenn `expiresAt` in der Zukunft liegt, das Ziel aktiv teilt, das Dokument nicht als pausiert markiert ist und sich die Squad-IDs mit den eigenen überschneiden. Clients werten zusätzlich den Profilstatus aus:

| Zustand | Bedingung | Anzeige |
|---|---|---|
| pausiert | Profil pausiert (live `paused` oder `timed` mit `sharingPausedUntil` in der Zukunft) | Status „Pausiert“, kein Pin |
| alt (`stale`) | kein Standort oder `updatedAt` älter als 5 Minuten | grauer Status-Punkt, kein Puls |
| live | Standort jünger als 5 Minuten | grüner Status-Punkt; Puls-Ring nur bei Update jünger als 2 Minuten |

Ein pausierter oder abgelaufener Standort wird nie als „live“ dargestellt. Die Distanz wird nur zwischen zwei sichtbaren Pins berechnet (Haversine bzw. `CLLocation.distance`); die eigene Distanz entfällt, pausierte Mitglieder haben keine Distanz.

### Auth und Konto

- Registrierung legt zuerst den Auth-Account an und schreibt dann `users/{uid}`. Schlägt das Profil fehl, wird der Auth-Account wieder gelöscht, damit kein halbes Konto zurückbleibt.
- Die Rules binden `uid` und `email` an das Auth-Token; `fcmTokens` ist auf 10 Einträge begrenzt, `activeSquadIds` auf 30.
- **Konto löschen** (nur mit Passwort-Bestätigung): Re-Authentifizierung, alle Squads verlassen inklusive Owner-Übergabe bzw. Löschung des letzten Squads, Standort, Tokens und `activeSquadIds` leeren, Profil löschen, Auth-Account löschen. Das mobile Client-SDK darf Auth-Accounts nach Re-Authentifizierung löschen; der letzte aktive Login sollte nicht zu alt sein.
- **Squad verlassen:** Der Owner übergibt die Owner-Rolle alphabetisch an das erste verbleibende Mitglied; ist er das letzte Mitglied, wird das Squad gelöscht. Jeder Client zeigt vorher einen passenden Bestätigungstext.

## Clients

### Android

- **DI:** Hilt (`di/AppModule.kt`) stellt Firebase, `FusedLocationProviderClient`, Repositories und Use Cases bereit. ViewModels sind `@HiltViewModel`.
- **Schichten:** `data/model` (Firestore-Contract), `data/remote` (Mappings, Auth, Fehlerübersetzung), `data/repository` (Auth, Squads, Standort, lokale Preferences, Widget), `domain/usecase` (Rundung, Statusauflösung, Distanz, Formatierer, Invite-Codes), `service`, `widget`, `ui`.
- **Lokaler Cache:** DataStore Preferences speichert den Widget-Snapshot (JSON) und App-Einstellungen. Firestore bleibt die Wahrheit für alle sichtbaren Daten; die Offline-Persistenz des Firestore-SDK übernimmt das Caching der Lesedaten.
- **Vordergrund-Service:** `LocationTrackingService` ist `foregroundServiceType="location"` und `START_STICKY`. Die Notification ist still, permanent und hat eine Aktion „Pause“ bzw. „Fortsetzen“, die `sharingMode` direkt setzt. Der Service beobachtet das Profil: Bei Pause, Timer oder leerer Squad-Liste werden Updates entfernt und das Dokument gelöscht; nach Ablauf des Timers oder einem Squad-Beitritt startet das Tracking mit einem frischen Fix.
- **Widget:** `SquadSpotWidget` (Glance) liest den Snapshot aus DataStore, zeigt bis zu 4 Mitglieder und öffnet per Klick den echten URI-Deep-Link `squadspot://squad/{squadId}`: Die Aktion startet `MainActivity` mit `Intent.ACTION_VIEW` und der URI als `data` (explizite Komponente, damit der Intent als Widget-PendingIntent erlaubt ist). `RefreshWidgetAction` schreibt einen frischen Snapshot und ruft `updateAll`. `WidgetRefreshWorker` (WorkManager, 15 min) hält den Snapshot aktuell, wenn die App nicht aktiv ist.
- **Deep Link:** `MainActivity` ist `singleTop` und verarbeitet `squadspot://squad/{squadId}` in `onCreate`/`onNewIntent` aus `intent.data`. Zusätzlich liest sie den historischen Extra `EXTRA_SQUAD_ID` und die FCM-Extras `squadId`/`squad_id`, die bei System-Benachrichtigungen ankommen. Der AppViewModel wählt den Squad auf der Karte aus.

### iOS

- **DI:** `AppContainer` erzeugt Services manuell nach `FirebaseApp.configure()` und reicht sie explizit in die Views. `SessionViewModel` beobachtet Firebase Auth und startet/beendet `SquadDirectory`, `TrackingCoordinator`, Token-Sync und Widget-Refresh.
- **State:** `@Observable`-Klassen (`SquadDirectory`, `SessionViewModel`, ViewModels, `AppRouter`, `SharedStore`) mit `@MainActor` für UI-nahe Typen. Views lesen den State direkt und binden ihn über `@Bindable` bzw. `@State`.
- **Standort:** `LocationManager` kapselt `CLLocationManager` und den Berechtigungsstufenwechsel. `TrackingCoordinator` verbindet Profil und Pipeline, veröffentlicht Standorte, löscht bei Pause/ohne Squad und plant den Timer-Neustart als `Task`. `allowsBackgroundLocationUpdates` wird nur mit `Always` gesetzt.
- **Karte:** SwiftUI `Map` mit `Annotation`-Pins (Liquid-Glass-Kreis, Initialen, Status-Punkt, Puls-Ring), horizontalem Squad-Picker und einem `.sheet` mit drei Detents (136 pt, 46 %, large). Der kollabierte Zustand erlaubt Interaktion mit der Karte dahinter.
- **Widget:** Die Extension enthält nur `SquadSpotWidget.swift`, `SquadSpotWidgetBundle.swift`, `WidgetSnapshot.swift` und `SharedStore.swift`. Sie liest den JSON-Snapshot aus dem App-Group-`UserDefaults` (`group.de.ariendev.squadspot`, Schlüssel `widget_snapshot_json`). Der TimelineProvider liefert einen Eintrag und fordert mindestens nach 15 Minuten einen neuen an; die App ruft `WidgetCenter.reloadTimelines` nach Uploads, Einstellungsänderungen, Squad-Änderungen und Push-Eingängen auf.
- **Deep Link:** `squadspot://squad/{squadId}` wird in `SquadSpotApp.onOpenURL` an `AppRouter` gegeben. Der Router setzt `pendingSquadId` und den Tab „Karte“; `MapView` konsumiert den Wert und wählt das Squad, auch wenn es erst nach dem Start geladen wird. Das Widget setzt denselben Link über `.widgetURL`; Benachrichtigungs-Taps öffnen ihn über `PushNotificationManager.onOpenSquad`.
- **Push:** `PushNotificationManager` registriert sich bei jedem Start mit Anmeldung erneut bei APNs (sofern Benachrichtigungen erlaubt sind) und lädt den FCM-Token in `users/{uid}.fcmTokens` hoch. APNs-Token werden manuell in `AppDelegate` an Firebase Messaging weitergereicht (`FirebaseAppDelegateProxyEnabled = false`). Vordergrund-Banner und Notification-Taps landen im `UNUserNotificationCenterDelegate`.
- **Assets:** `Assets.xcassets` enthält `AppIcon` (alle iPhone-Größen und 1024 px) und `LaunchBackground`; die Startansicht nutzt die Farbe aus dem Katalog.

### Web

- **Stack:** React 19, Vite, TypeScript (strict), Firebase JS SDK (Auth/Firestore), Leaflet 1.9 mit OpenStreetMap-Kacheln. Einstieg: `apps/web/src/main.tsx`, Konfiguration aus `VITE_FIREBASE_*` (Standard-Projekt `squadspot-67`).
- **Daten:** `hooks/useSquadDirectory.ts` spiegelt die iOS-Klasse `SquadDirectory`: Listener nur per Dokument-ID (eigenes Profil → `activeSquadIds` → Squads → Mitgliederprofile → Standorte), Statusauflösung und Distanz in `lib/domain.ts` identisch zu den Apps. Keine Sammlungsabfragen. Standort-Listener werden nur für Mitglieder gehalten, die laut Profil aktiv teilen; pausierte Mitglieder werden übersprungen.
- **Schreiben:** `lib/firestore.ts` Registrierung (`users/{uid}` einmalig, gemeinsam mit dem Bootstrap nach Login), Squad erstellen (Batch: Squad + `activeSquadIds`, 6-facher Retry bei Code-Kollision) und Beitreten (Batch). Abmelden, Passwort-Reset und Fehlerübersetzung in `lib/auth.ts` und `lib/errors.ts`. Kein Schreiben von `locations/{uid}`, keine FCM-Tokens, keine Konto-Löschung und kein Verlassen von Squads (dafür die Apps nutzen).
- **Karte:** `components/MapPanel.tsx` erstellt die Leaflet-Karte einmal, pflegt Marker als `divIcon` mit Initialen, Status-Punkt und Puls-Ring bei Update < 2 Min., passt den Ausschnitt pro Squad einmalig an und zentriert auf ein ausgewähltes Mitglied. Kacheln werden per CSS-Filter monochrom (hell) bzw. invertiert (dunkel) dargestellt.
- **UI:** `AuthView` (Anmelden/Registrieren/Passwort-Reset), `Dashboard` (Kopfzeile, Seitenpanel mit Squad-Auswahl, Invite-Code-Kopieren, Mitgliederliste, Formulare) und `ConfigMissing` (Einrichtungsseite, wenn `apiKey`/`appId` fehlen). Standort-Teilen ist in der UI deutlich als App-Funktion markiert; der Browser fragt nie nach dem Standort.
- **Hosting:** `apps/web/firebase.json` (SPA-Rewrite, `predeploy: npm run build`) und `apps/web/.firebaserc` mit `squadspot-67`.

## Widget-Snapshot

Beide Widgets zeigen denselben Snapshot-Inhalt:

- `squadId` (optional), `squadName`
- bis zu 4 Mitglieder: `uid`, `displayName`, `initials`, `distanceMeters` (optional), `updatedAt` (optional), `batteryLevel` (optional), `isCharging`, `status` (`live` | `stale` | `paused`)
- `generatedAt`

Aktualisierung: Android DataStore-JSON, iOS App-Group-UserDefaults-JSON (Millisekunden-Zeitstempel). Der Snapshot enthält nur Daten, die dem Nutzer ohnehin sichtbar sind, und wird nur aus Firestore-Daten des angemeldeten Nutzers gebaut.

## Push (FCM)

Die Clients registrieren FCM-Tokens in `users/{uid}.fcmTokens` und entfernen sie beim Abmelden. Android liest den aktuellen Token nach Login und beim Start mit Anmeldung (`AuthRepository.syncCurrentFcmToken`) und empfängt Nachrichten in `SquadFcmService`; iOS erledigt Registrierung, Token-Sync, Vordergrund-Banner und Taps in `PushNotificationManager`. Der Sender liegt in `shared/firestore/functions`:

- **`notifySquadMemberJoined`** (Firestore-Trigger auf `squads/{squadId}`): Meldet neue Mitglieder an die bisherigen Mitglieder und räumt `alertState` für ausgetretene Mitglieder auf.
- **`cleanupSquadAlertState`** (Firestore-Trigger auf Delete von `squads/{squadId}`): löscht `alertState`-Dokumente des Squads.
- **`notifyStaleLocations`** (Zeitplan alle 15 Minuten): Prüft aktiv teilende Mitglieder; ist `locations/{uid}.updatedAt` älter als 10 Minuten, erhalten die übrigen Mitglieder einmal pro Stale-Phase einen Hinweis. Der Zustand wird in `alertState/{squadId}_{memberUid}` gehalten (nur Admin SDK, für Clients gesperrt).
- **`sendSquadInvite`** (Callable): Angemeldete Squad-Mitglieder können eine E-Mail-Adresse einladen; die Antwort ist immer `{ ok: true }`.

Nachrichten werden als Notification + Data gesendet (Titel/Text für die Systemanzeige, dazu String-Daten mit `type`, `squadId`, `title`, `body`; keine Koordinaten). Android zeigt System-Nachrichten im Kanal `squadspot_updates` mit `ic_stat_location` (Manifest-Metadaten, Kanalanlage in `SquadSpotApp`); Taps öffnen `MainActivity` per URI bzw. `squadId`-Extra. iOS zeigt Vordergrund-Nachrichten als Banner und öffnet beim Tap das Squad. Ungültige Tokens entfernt der Sender automatisch. Der Datenvertrag steht in `shared/firestore/SCHEMA.md`.

## Firestore-Zugriffsmuster und Grenzen

- **Zugriff nur per ID:** `getDocument`/Listener auf `users/{uid}`, `squads/{code}`, `locations/{uid}`. Keine `where`-Abfragen, keine zusammengesetzten Indexe.
- **Regelprüfungen:** Profilfelder und Typen, monotone Zeitstempel (Toleranz ±5 s), Standort-Schema, Squad-Übergänge, `getAfter()` für Batches.
- **Schreiblast:** Ein bewegter Client schreibt höchstens etwa alle 10–15 Sekunden. Firestore empfiehlt maximal etwa eine Schreiboperation pro Sekunde pro Dokument; das wird eingehalten.
- **TTL:** `expiresAt` ist als TTL-Feld vorgesehen und wird einmalig im Projekt aktiviert. Die Sichtbarkeit hängt nicht vom TTL-Job ab.
- **Fehlerverhalten:** Standort-Uploads und Widget-Refreshes sind „best effort“ und werden beim nächsten Fix bzw. Timer wiederholt. Auth- und Squad-Aktionen zeigen deutsche Fehlermeldungen und blockieren Doppelklicks über einen Pending-Zustand. Ein fehlgeschlagener Upload hinterlässt kein als „live“ markiertes altes Dokument, weil der Status zusätzlich aus `updatedAt` berechnet wird.

## Designsystem

`shared/design-tokens/tokens.json` ist die Quelle für Farben, Glas-Deckkraft, Radien, 8-pt-Raster und Typografie. Android (Compose Material 3, `ui/theme/Theme.kt`), iOS (`Core/DesignSystem/DesignSystem.swift`, `Components.swift`) und Web (`apps/web/src/styles.css`, CSS-Variablen mit `prefers-color-scheme`) bilden die Tokens mit denselben Werten ab: Hintergrund `#F7F7F5`/`#0A0A0A`, Surface `#FFFFFF`/`#141414`, Hairline-Border, Primär-/Sekundärtext, ein Live-Akzent (`#00C853`/`#00E676`). Karten sind 20 pt gerundet, Pills 999 pt. Blur entsteht auf Android über `RenderEffect`/Glas-Surfaces, auf iOS über `.ultraThinMaterial` und im Web über `backdrop-filter`.
