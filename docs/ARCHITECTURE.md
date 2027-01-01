# SquadSpot — Architektur

SquadSpot ist ein Monorepo mit zwei nativen Clients, einer Web-App und einem gemeinsamen Backend. Es gibt keinen eigenen Anwendungsserver: **Supabase** (kostenloser Tarif) liefert Postgres, Auth (E-Mail/Passwort) und Realtime; die statische Web-App wird über **Cloudflare Pages** (kostenloser Tarif) ausgeliefert. Die Sicherheitsgrenze sind Row-Level-Security-Regeln in Postgres. Schreibende Squad- und Standortaktionen laufen über `SECURITY DEFINER`-RPCs; die Clients lesen nur, was die RLS-Regeln erlauben. Remote-Push (FCM/APNs) gibt es nicht mehr.

## Überblick

```text
┌──────────────────────┐        ┌──────────────────────┐        ┌──────────────────────┐
│ Android (Kotlin)     │        │ iOS (SwiftUI)        │        │ Web (React/Vite)     │
│ Compose · Hilt       │        │ @Observable · MVVM   │        │ @supabase/supabase-js│
│ supabase-kt 3.0.3    │        │ supabase-swift 2.56  │        │ Leaflet + OSM        │
│ Glance Widget        │        │ WidgetKit Extension  │        │ Cloudflare Pages     │
└──────────┬───────────┘        └──────────┬───────────┘        └──────────┬───────────┘
           │ HTTPS (PostgREST, Auth, Realtime WSS) gescoped durch RLS      │
           ▼                               ▼                               ▼
┌───────────────────────────────────────────────────────────────────────────────────────┐
│ Supabase Free (Postgres + Auth + Realtime)                                            │
│ profiles · squads · locations                                                         │
│ RPCs: create_squad · join_squad · leave_squad · rename_squad · publish_location ·     │
│       publish_web_location · delete_my_account · get_squad_members                    │
│ Trigger: auth.users → profiles; RLS-Helfer: shares_squad, can_see_location            │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

Die **Web-App** (`apps/web`) nutzt dasselbe Backend über `@supabase/supabase-js`, wird kostenlos über Cloudflare Pages ausgeliefert und schreibt Squads (per RPC), den Anzeigenamen und – nur auf Knopfdruck – einen einmaligen Browser-Standort über `publish_web_location` (1 Stunde gültig, `source = 'web'`). Sie ist auf Deutsch und Englisch verfügbar, hat einen echten Hell/Dunkel/Sytem-Umschalter, Einstellungen (Profilbild wählen/entfernen, Name ändern, Konto löschen) sowie die Seiten `/impressum` und `/datenschutz`. Profilbilder liegen im öffentlichen Supabase-Storage-Bucket `avatars` (Pfad `<uid>/<uuid>.jpg`); die Standortabfrage startet synchron im Klick-Gestus und fällt bei einem Timeout auf eine gröbere Ortung zurück.

## Entscheidungen mit Tragweite

### Squad-ID = Invite-Code

Ein Squad wird unter `squads.id` gespeichert, wobei die ID der sechsstellige Invite-Code ist (`^[A-Z0-9]{6}$`). Clients können Squads nicht auflisten: Die RLS-Regel erlaubt `SELECT` nur für Mitglieder (`auth.uid() = any(member_uids)`). Wer einen Code kennt, wird über die RPC `join_squad(code)` Mitglied; die RPC prüft Code-Format, Existenz, Mitgliederlimit (50) und Squad-Limit (30) und trägt die ID atomar in `squads.member_uids` und `profiles.active_squad_ids` ein. Der Code bleibt ein Zugangsschlüssel mit begrenzter Entropie (36^6 ≈ 2,18 Mrd.) und ohne eingebaute Ratenbegrenzung.

### Array-Denormalisierung statt Joins

`profiles.active_squad_ids` und `squads.member_uids` spiegeln die Mitgliedschaft als Arrays. Dadurch bleiben die bisherigen Client-Modelle und die RLS-Prüfungen einfach (`&&`-Überschneidung), und das Laden braucht nur vier Abfragen:

1. eigenes Profil (`profiles` where `id = uid`; einzige direkte Profilabfrage, liefert `email` und `active_squad_ids`)
2. Squads (`squads` where `id in active_squad_ids`)
3. Profile aller Mitglieder über die RPC `get_squad_members()` (öffentliche Felder, ohne `email` und `active_squad_ids`)
4. Standorte aller Mitglieder (`locations` where `uid in member_uids`)

Konsistenz erzwingen die RPCs (alle Schreibzugriffe auf Mitgliedschaften laufen über sie) und Spaltenrechte: `authenticated` darf `profiles` nur in `display_name`, `initials`, `sharing_mode`, `sharing_precision`, `sharing_paused_until` und `avatar_path` ändern; `avatar_path` muss in den eigenen UID-Ordner zeigen (`profiles_before_update`).

### RPCs statt direkter Schreiber

| RPC | Wirkung |
|---|---|
| `create_squad(p_name)` | erzeugt Code, Squad und Mitgliedschaft; max. 30 Squads pro Nutzer |
| `join_squad(p_code)` | tritt bei; idempotent; max. 50 Mitglieder |
| `leave_squad(p_squad_id)` | verlässt Squad; Owner-Übergabe an das alphabetisch erste verbleibende Mitglied; letztes Mitglied löscht den Squad; löscht den eigenen Standort, wenn kein Squad übrig ist |
| `rename_squad(p_squad_id, p_name)` | benennt um (nur Mitglieder) |
| `get_squad_members()` | liefert eigenes Profil und Profile aller Squad-Mitglieder mit öffentlichen Feldern (`id`, `display_name`, `initials`, `avatar_path`, `sharing_mode`, `sharing_precision`, `sharing_paused_until`, `created_at`, `updated_at`); niemals `email` oder `active_squad_ids` |
| `publish_location(...)` | rundet bei „Grob“ auf zwei Nachkommastellen, prüft Wertebereiche, setzt `updated_at`/`expires_at` (24 h), `squad_ids` und `source = 'app'` serverseitig; gibt `[]` zurück und löscht die eigene Zeile, wenn pausiert, Timer läuft oder kein Squad existiert |
| `publish_web_location(p_lat, p_lng, p_accuracy_meters)` | einmaliger Standort aus dem Browser für Nutzer ohne App; nutzt dieselben Prüfungen wie `publish_location`, markiert die Zeile als `source = 'web'` und kürzt die Sichtbarkeit auf 1 Stunde; gibt `[]` zurück, wenn pausiert wird oder kein Squad existiert |
| `delete_my_account()` | verlässt alle Squads, löscht Standort, Profil und `auth.users`-Zeile; die Apps verifizieren vorher das Passwort per erneutem Login, die Web-App bestätigt per Eingabe von `LÖSCHEN`/`DELETE` (auch für Google-Konten) und entfernt vorher das Profilbild über die Storage-API (Supabase verbietet direkte SQL-Löschungen auf Storage-Tabellen) |

Alle RPCs sind `SECURITY DEFINER` mit festem `search_path`, laufen als Funktionsbesitzer und sind nur für `authenticated` ausführbar. Sie sperren das Profil per Advisory-Lock und den Squad per `FOR UPDATE`, damit parallele Beitritte weder das 50er-Limit noch die 30er-Grenze überschreiten.

### RLS ohne Rekursion

RLS-Regeln auf `profiles` dürfen nicht direkt `profiles` abfragen (Endlosrekursion). Deshalb kapseln die `SECURITY DEFINER`-Funktionen `shares_squad(target)` und `can_see_location(owner)` die Prüfungen:

- **profiles:** nur das eigene Profil (`id = auth.uid()`). Direkte `SELECT`-Abfragen anderer Profile liefern null Zeilen, und Realtime sendet `profiles`-Änderungen nur an den Besitzer. Die öffentlichen Profilfelder aller Squad-Mitglieder liefert die `SECURITY DEFINER`-RPC `get_squad_members()` (ohne `email` und `active_squad_ids`). Dadurch können Mitglieder weder E-Mail-Adressen noch Invite-Codes anderer Squads lesen.
- **squads:** nur eigene Mitgliedschaft.
- **locations:** eigene Zeile oder (`expires_at > now()` und `sharing_mode <> 'paused'` und Zielprofil teilt aktiv (`live` oder `timed` mit abgelaufenem Timer) und gemeinsamer Squad).

Direkte Tabellenrechte: `anon`/`authenticated` haben kein `INSERT/UPDATE/DELETE` auf `profiles` oder `squads`; `locations` erlaubt nur `DELETE` der eigenen Zeile. Der `anon`-Select auf `profiles` liefert immer null Zeilen (Policies gelten nur für `authenticated`) und dient allein dem Keep-Alive-Ping.

### Pause blendet aus und löscht

Pausieren setzt `sharing_mode = 'paused'` (oder `timed` mit `sharing_paused_until`). Die RLS-Regel blendet den Standort sofort für alle anderen aus, selbst wenn ein Client das Löschen nicht mehr geschafft hat. Zusätzlich löscht der Client `locations/{uid}` und stoppt die Standort-Pipeline. `publish_location` verweigert das Schreiben und löscht die Zeile, solange pausiert wird oder kein Squad existiert. Nach Ablauf des Timers teilt der Client wieder live, sobald ein frischer Standort vorliegt.

### Profile per Trigger

Registrierung läuft über `supabase.auth.signUp` mit `options.data.display_name` (Web) bzw. demselben Metadatenfeld in Android/iOS. Google-Konten werden über `signInWithOAuth` (Web) bzw. `signInWithOAuth(provider: .google, redirectTo: squadspot://login-callback)` (iOS) angemeldet; der Trigger auf `auth.users` liest dann `full_name`/`name` aus den Google-Metadaten. Der Trigger legt die Zeile in `profiles` an (Initialen und E-Mail-Fallback inklusive). Clients schreiben bei der Registrierung keine Profile und können kein halbes Konto hinterlassen. `email`, `id`, `created_at` und `active_squad_ids` sind für direkte Client-Updates gesperrt; `initials` und `updated_at` setzt ein Trigger immer serverseitig. `avatar_path` prüft derselbe Trigger: Erlaubt ist nur ein Pfad im eigenen `<uid>/`-Ordner mit Bild-Endung (`.jpg`, `.jpeg`, `.png`, `.webp`), sonst `Ungültiger Avatar-Pfad.`.

### Realtime als Hinweis, nicht als Quelle

Alle drei Clients abonnieren `postgres_changes` auf `profiles`, `squads` und `locations` (ohne Filter; RLS begrenzt die Zustellung: `profiles`-Ereignisse erreichen nur den Besitzer, Änderungen anderer Mitglieder kommen über `squads`-/`locations`-Ereignisse oder spätestens beim Fallback-Reload). Jedes Ereignis löst einen **Reload des Verzeichnisses** aus (Profil, Squads, `get_squad_members`, Standorte; entprellt ~300 ms). Zusätzlich lädt der Client spätestens nach 60 Sekunden neu (Web/Android 45–60 s, iOS 60 s). So bleiben fehlende Ereignisse, Reconnects oder RLS-Eigenheiten harmlos. Die Tabellen sind in `supabase_realtime` aufgenommen und haben `REPLICA IDENTITY FULL`, damit Realtime RLS auch für alte Zeilen prüfen kann.

## Datenfluss

### Standort schreiben (nur Apps)

1. **Permission:** Android fragt erst Vordergrund-Standort ab, danach Hintergrund-Standort und Benachrichtigungen jeweils über eine erklärende UI. iOS fragt `WhenInUse` ab und führt danach ein explizites Upgrade auf `Always` durch.
2. **Bewegung erkennen:** Android vergleicht Geschwindigkeit (> 1,2 m/s) und Bewegung (≥ 25 m) im Foreground-Service. iOS macht dasselbe im `CLLocationManagerDelegate`.
3. **Adaptive Intervalle:**

   | Zustand | Android (`LocationRequest`) | iOS (`CLLocationManager`) |
   |---|---|---|
   | Bewegung | `PRIORITY_HIGH_ACCURACY`, 10 s, 15 m Mindestdistanz, max. Verzögerung 15 s | `kCLLocationAccuracyBest`, `distanceFilter = 15`; zusätzlich Significant-Change-Monitoring |
   | Stillstand | `PRIORITY_BALANCED_POWER_ACCURACY`, 120 s, 100 m, max. Verzögerung 240 s | `kCLLocationAccuracyHundredMeters`, `distanceFilter = 100` |
   | Pause / kein Squad | Updates entfernt, Zeile gelöscht, Service bleibt für Timer/Squad-Beitritt bereit | Alle Updates gestoppt (inkl. Significant-Change), Zeile gelöscht |

   Nach 5 Minuten ohne Bewegung fällt der Client in den Stillstandsmodus zurück.
4. **Aufbereitung:** Beide Clients runden bei `sharingPrecision == "coarse"` bereits lokal auf zwei Nachkommastellen (der Server rundet zusätzlich). `accuracyMeters`, `speedMps`, `heading`, `batteryLevel`, `isCharging` werden mitgeführt.
5. **Schreiben:** `rpc("publish_location", ...)` upsertet `locations/{uid}`. Der Server setzt `precision`, `sharing_mode`, `squad_ids`, `source = 'app'`, `updated_at = now()` und `expires_at = now() + 24h`. Ein Realtime-Ereignis (plus Reload) aktualisiert die Karte der anderen Mitglieder. Die Web-App nutzt stattdessen `rpc("publish_web_location", ...)` für einen einzelnen Browser-Standort; dieser setzt `source = 'web'` und `expires_at = now() + 1h`, und die UI zeigt „Einmalig im Browser geteilt von …“.

### Standort lesen und darstellen

Die RLS-Regel gibt fremde Standorte nur frei, wenn sie nicht abgelaufen sind, das Zielprofil aktiv teilt und ein gemeinsamer Squad existiert. Clients werten zusätzlich den Profilstatus aus:

| Zustand | Bedingung | Anzeige |
|---|---|---|
| pausiert | Profil pausiert (live `paused` oder `timed` mit `sharingPausedUntil` in der Zukunft) | Status „Pausiert“, kein Pin |
| alt (`stale`) | kein Standort oder `updatedAt` älter als 5 Minuten | grauer Status-Punkt, kein Puls |
| live | Standort jünger als 5 Minuten | grüner Status-Punkt; Puls-Ring nur bei Update jünger als 2 Minuten |

Die Distanz wird nur zwischen zwei sichtbaren Pins berechnet (Haversine bzw. `CLLocation.distance`); die eigene Distanz entfällt, pausierte Mitglieder haben keine Distanz.

### Auth und Konto

- **Registrierung:** `signUp` mit E-Mail, Passwort und Metadaten `display_name`; Validierung im Client (Name 2–60 Zeichen, Passwort ≥ 8). Der Profil-Trigger legt die Zeile an. Ist „Confirm email“ in Supabase aktiv, liefert `signUp` keine Sitzung; die App zeigt dann einen erklärenden Hinweis. Bestehende E-Mail-Adressen werden über `identities: []` bzw. den Fehlercode `user_already_exists` erkannt.
- **Anmeldung:** `signInWithPassword` (E-Mail kleingeschrieben/geschnitten).
- **Passwort-Reset:** `resetPasswordForEmail`; der Link öffnet die in Supabase konfigurierte Site URL (Web-App). Die Web-App erkennt `PASSWORD_RECOVERY` bzw. `type=recovery` und zeigt das Formular „Neues Passwort“ (`updateUser({ password })`); bei abgelaufenen oder ungültigen Links (`error`/`error_code` in der URL) erscheint auf der Anmeldeseite „Der Link ist ungültig oder abgelaufen …“. Apps rufen `resetPasswordForEmail` ohne Redirect auf und nutzen dieselbe Seite. Der eingebaute Test-Mailversand liefert nur an Team-Adressen des Supabase-Projekts; für andere Empfänger ist eigener SMTP-Versand nötig (Authentication → SMTP Settings).
- **Konto löschen (Apps):** Passwort abfragen, `signInWithPassword(email, passwort)` als erneute Bestätigung (Fehler → „Das Passwort ist falsch.“), dann `rpc("delete_my_account")`, danach lokal abmelden und lokale Daten/Widget leeren. Die RPC entfernt Mitgliedschaften inklusive Owner-Übergabe, Standort, Profil und `auth.users`-Zeile.
- **Squad verlassen:** Owner-Übergabe an das alphabetisch erste verbleibende Mitglied (by uid text); letztes Mitglied löscht den Squad. Jeder Client zeigt vorher einen passenden Bestätigungstext.

## Clients

### Android

- **DI:** Hilt (`di/AppModule.kt`) stellt den `SupabaseClient` (Auth, Postgrest, Realtime), `FusedLocationProviderClient`, Repositories und Use Cases bereit. ViewModels sind `@HiltViewModel`.
- **Konfiguration:** `BuildConfig.SUPABASE_URL` und `BuildConfig.SUPABASE_ANON_KEY` aus Gradle-Property/Umgebungsvariable (Platzhalter als Default). Kein `google-services.json` mehr.
- **Schichten:** `data/model` (unveränderte camelCase-Modelle, Millisekunden-Timestamps), `data/remote` (Supabase-DTOs, Mapper, Auth, Fehlerübersetzung), `data/repository` (Auth, Squads, Standort, lokale Preferences, Widget), `domain/usecase` (Rundung, Statusauflösung, Distanz, Formatierer, Invite-Codes), `service`, `widget`, `ui`.
- **Daten:** `SquadRepository` hält einen Snapshot-Store (StateFlow) mit eigenem Profil, Squads, Mitgliederprofilen (über `get_squad_members()`) und sichtbaren Standorten. `SquadRepository` lädt bei Realtime-Ereignissen (entprellt 300 ms) und alle 45 Sekunden neu; ein 30-Sekunden-Ticker berechnet Status neu. Öffentliche Flows (`profileFlow`, `squadsFlow`, `membersFlow`, `squadFlow`, `locationFlow`) bleiben für die UI stabil.
- **Lokaler Cache:** DataStore Preferences speichert den Widget-Snapshot und App-Einstellungen. Supabase ist die Wahrheit für alle sichtbaren Daten; die UI hält den zuletzt geladenen Snapshot im Speicher.
- **Vordergrund-Service:** `LocationTrackingService` ist `foregroundServiceType="location"` und `START_STICKY`. Die Notification ist still, permanent und hat eine Aktion „Pause“ bzw. „Fortsetzen“, die `sharingMode` direkt setzt. Der Service beobachtet das Profil: Bei Pause, Timer oder leerer Squad-Liste werden Updates entfernt und die Zeile gelöscht; nach Ablauf des Timers oder einem Squad-Beitritt startet das Tracking mit einem frischen Fix. Standort-Uploads laufen über `publish_location`.
- **Hinweise:** `SquadUpdateNotifier` erzeugt lokale Benachrichtigungen (neues Mitglied, Standort > 10 Minuten alt, einmal pro Stale-Phase) über den bestehenden Kanal `squadspot_updates`, dedupliziert, mit Deep Link `squadspot://squad/{squadId}`. Es gibt keinen Fern-Push-Empfänger mehr.
- **Widget:** `SquadSpotWidget` (Glance) liest den Snapshot aus DataStore, zeigt bis zu 4 Mitglieder und öffnet per Klick den URI-Deep-Link `squadspot://squad/{squadId}`: Die Aktion startet `MainActivity` mit `Intent.ACTION_VIEW` und der URI als `data`. `RefreshWidgetAction` schreibt einen frischen Snapshot und ruft `updateAll`. `WidgetRefreshWorker` (WorkManager, 15 min) hält den Snapshot aktuell.
- **Deep Link:** `MainActivity` ist `singleTop` und verarbeitet `squadspot://squad/{squadId}` in `onCreate`/`onNewIntent` aus `intent.data`. Zusätzlich wird der historische Extra `EXTRA_SQUAD_ID` gelesen. Der AppViewModel wählt den Squad auf der Karte aus.

### iOS

- **DI:** `AppContainer` erzeugt den `SupabaseClient` (URL und Publishable/anon key aus `SupabaseConfig`) und die Services und reicht sie explizit in die Views. `SessionViewModel` beobachtet den Auth-Stream (`authStateChanges`; auch das anfängliche Ereignis mit `nil` beendet den Ladezustand) und startet/beendet `SquadDirectory`, `TrackingCoordinator` und Widget-Refresh.
- **State:** `@Observable`-Klassen (`SquadDirectory`, `SessionViewModel`, ViewModels, `AppRouter`, `SharedStore`) mit `@MainActor` für UI-nahe Typen. Views lesen den State direkt und binden ihn über `@Bindable` bzw. `@State`.
- **Daten:** `SupabaseService` kapselt PostgREST-Abfragen, RPCs und die snake_case-DTOs; `SquadDirectory` lädt eigenes Profil, Squads, Mitgliederprofile (`get_squad_members()`) und Standorte, abonniert Realtime-Änderungen (entprellt), lädt alle 60 Sekunden nach und wiederholt einen fehlgeschlagenen Erststart bis zu viermal (danach Fehleransicht mit „Erneut versuchen“). Lokale Hinweise (neues Mitglied, Standort veraltet) werden bei Änderungen erzeugt. Beim Abmelden löscht die App die eigene Standortzeile (best effort), damit der letzte Standort nicht bis zum Ablauf sichtbar bleibt.
- **Standort:** `LocationManager` kapselt `CLLocationManager` und den Berechtigungsstufenwechsel. `TrackingCoordinator` verbindet Profil und Pipeline, veröffentlicht Standorte per `publish_location`, löscht bei Pause/ohne Squad und plant den Timer-Neustart als `Task`. `allowsBackgroundLocationUpdates` wird nur mit `Always` gesetzt.
- **Karte:** SwiftUI `Map` mit `Annotation`-Pins (Liquid-Glass-Kreis, Initialen, Status-Punkt, Puls-Ring), horizontalem Squad-Picker und einem `.sheet` mit drei Detents (136 pt, 46 %, large).
- **Widget:** Die Extension enthält nur `SquadSpotWidget.swift`, `SquadSpotWidgetBundle.swift`, `WidgetSnapshot.swift` und `SharedStore.swift`. Sie liest den JSON-Snapshot aus dem App-Group-`UserDefaults` (`group.de.ariendev.squadspot`, Schlüssel `widget_snapshot_json`). Der TimelineProvider liefert einen Eintrag und fordert mindestens nach 15 Minuten einen neuen an; die App ruft `WidgetCenter.reloadTimelines` nach Uploads, Einstellungsänderungen, Squad-Änderungen und lokalen Hinweisen auf.
- **Deep Link:** `squadspot://squad/{squadId}` wird in `SquadSpotApp.onOpenURL` an `AppRouter` gegeben. Der Router setzt `pendingSquadId` und den Tab „Karte“; `MapView` konsumiert den Wert. Das Widget setzt denselben Link über `.widgetURL`; Benachrichtigungs-Taps öffnen ihn über `PushNotificationManager.onOpenSquad`.
- **Hinweise:** `PushNotificationManager` verwaltet nur noch lokale Benachrichtigungen (Berechtigung, Anzeige, Tap-Weiterleitung). APNs/FCM-Registrierung, `aps-environment` und der Hintergrundmodus `remote-notification` sind entfernt.
- **Assets:** `Assets.xcassets` enthält `AppIcon` (alle iPhone-Größen und 1024 px) und `LaunchBackground`.

### Web

- **Stack:** React 19, Vite, TypeScript (strict), `@supabase/supabase-js`, Leaflet 1.9 mit OpenStreetMap-Kacheln. Einstieg: `apps/web/src/main.tsx`, Konfiguration aus `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY`.
- **Auth:** `lib/auth.ts` kapselt Registrierung (`signUp` mit `display_name`), Anmeldung, **Google OAuth** (`signInWithOAuth`), Passwort-Reset, Passwortänderung, Anzeigename ändern (`profiles.display_name`), Konto löschen (Passwort-Bestätigung bzw. bei reinen Google-Konten nur UI-Bestätigung, dann `delete_my_account`; die Avatar-Datei wird vorher best effort aus dem Storage gelöscht) und Abmeldung. `hooks/useAuthUser.ts` beobachtet die Sitzung; `hooks/usePasswordRecovery.ts` erkennt den Reset-Link (und abgelaufene/ungültige Links mit `error`/`error_code`), `App.tsx` zeigt dann `ResetPasswordView` bzw. den Hinweis auf der Anmeldeseite.
- **Daten:** `hooks/useSquadDirectory.ts` lädt eigenes Profil → Squads → Mitgliederprofile (`get_squad_members()`) → Standorte, abonniert Realtime-Ereignisse (entprellt 300 ms) und lädt alle 60 Sekunden nach (mit kurzen Wiederholungen, falls das Profil direkt nach der Registrierung noch fehlt). Statusauflösung und Distanz in `lib/domain.ts` sind identisch zu den Apps. Standort-Schreibzugriffe gibt es nur über den Einmal-Teilen-Knopf (`publish_web_location`), siehe unten.
- **Schreiben:** `lib/squads.ts` ruft `create_squad`, `join_squad`, `rename_squad` und `leave_squad` auf. `lib/auth.ts` ändert den Anzeigenamen und löscht Konten (`delete_my_account`). `lib/location.ts` teilt den Browser-Standort einmalig über `publish_web_location` (`navigator.geolocation.getCurrentPosition`, kein laufendes Tracking): Der erste Aufruf startet synchron im Klick-Gestus (iPadOS-Safari zeigt den Standortdialog nur dann), ein Watchdog beendet hängende Dialoge (60 s, bei iOS-Home-Screen-Apps 20 s), nach einem Timeout folgt ein zweiter Versuch mit geringerer Genauigkeit, und Fehler werden als `denied`, `timeout`, `stalled`, `embedded` (iframe/Vorschau), `insecure` oder `unsupported` unterschieden. In eingebetteten Vorschauen und Home-Screen-Apps zeigt die Karte Hinweise und „In neuem Tab öffnen“; auf iPhone/iPad erscheint bei Standortfehlern eine Anleitung für die Safari-Einstellungen.
- **Profilbilder:** `lib/avatars.ts` schneidet gewählte Bilder clientseitig quadratisch zu, skaliert sie auf 256 px und exportiert JPEG; Upload und Löschen laufen über die Storage-API gegen den Bucket `avatars` (`<uid>/<uuid>.jpg`), der Pfad wird in `profiles.avatar_path` gespeichert. `components/Avatar.tsx` zeigt das Bild über die öffentliche Storage-URL und fällt bei fehlender Datei oder Ladefehler auf die Initialen zurück. `SettingsView` lädt ein Bild sofort beim Auswählen hoch (ohne separaten Speichern-Knopf) und entfernt es auf Wunsch wieder; Kopfzeile, Mitgliederliste und Karten-Pins nutzen denselben Avatar. Vor dem Löschen des Kontos entfernt die Web-App die Avatar-Datei best effort über die Storage-API.
- **Karte:** `components/MapPanel.tsx` erstellt die Leaflet-Karte einmal, pflegt Marker als `divIcon` mit Profilbild (Fallback Initialen), Status-Punkt und Puls-Ring bei Update < 2 Min., passt den Ausschnitt pro Squad einmalig an und zentriert auf ein ausgewähltes Mitglied. Kacheln werden per CSS-Filter monochrom (hell) bzw. invertiert (dunkel) dargestellt.
- **UI:** `AuthView` (Anmelden/Registrieren/Google/Passwort-Reset), `ResetPasswordView` (Neues Passwort), `Dashboard` (Kopfzeile mit Design-Schnellumschalter und Einstellungen, Seitenpanel mit Squad-Auswahl, Umbenennen, Verlassen, Invite-Code-Kopieren, Mitgliederliste, Einmal-Teilen-Karte, Formulare), `SettingsView` (Profilbild, Anzeigename, Design, Sprache, Rechtstexte, „Made with <3 by arien-dev“, Konto löschen), `LegalView` (`/impressum`, `/datenschutz`), `ConfigMissing` (Einrichtungsseite, wenn URL/Key fehlen).
- **Sprache & Design:** `lib/i18n.ts` hält die Wörterbücher DE/EN, `lib/preferences.tsx` verwaltet Sprache und Design (`localStorage`, `data-theme="system" | "light" | "dark"` auf `<html>`, CSS-Tokens entsprechend). Die Sprache folgt initial `navigator.language`.
- **Routing:** `lib/router.ts` ist ein kleiner Pathname-Router (`popstate`); `apps/web/public/_redirects` liefert auf Cloudflare Pages alle Pfade an `index.html` aus.
- **Einmaliger Browser-Standort:** Teilt jemand ohne App seinen Standort, zeigt die Mitgliederliste „Einmalig im Browser geteilt von …“ und die Karte kennzeichnet den Pin gestrichelt; die Zeile läuft nach 1 Stunde ab und wird nicht aktualisiert. Die App ersetzt sie beim nächsten Upload (`source = 'app'`).
- **Hosting:** Cloudflare Pages (Free) über die Git-Integration: Jeder Push auf `main` baut `apps/web` mit `npm run build` (Root `apps/web`, Ausgabe `dist`, `NODE_VERSION=22`) und liefert die statischen Dateien unter `https://<projektname>.pages.dev` oder einer eigenen Domain aus; absolute Asset-Pfade (`base: '/'`). `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` sind im Pages-Projekt hinterlegt (Vite bettet sie beim Build ein; nach Änderung „Retry deployment“). `.github/workflows/web-ci.yml` prüft nur Tests und Build.

## Widget-Snapshot

Beide Widgets zeigen denselben Snapshot-Inhalt:

- `squadId` (optional), `squadName`
- bis zu 4 Mitglieder: `uid`, `displayName`, `initials`, `distanceMeters` (optional), `updatedAt` (optional), `batteryLevel` (optional), `isCharging`, `status` (`live` | `stale` | `paused`)
- `generatedAt`

Aktualisierung: Android DataStore-JSON, iOS App-Group-UserDefaults-JSON (Millisekunden-Zeitstempel). Der Snapshot enthält nur Daten, die dem Nutzer ohnehin sichtbar sind, und wird nur aus Supabase-Daten des angemeldeten Nutzers gebaut.

## Hinweise (lokal statt Push)

FCM und APNs sind entfernt. Die Clients erkennen Änderungen am eigenen Verzeichnis (Realtime + Reload) und zeigen lokale Benachrichtigungen:

- **Neues Mitglied:** erscheint ein neuer `uid` in einem Squad, den der Client nicht selbst ausgelöst hat (eigener Beitritt wird nicht gemeldet).
- **Standort veraltet:** ein aktiv teilendes Mitglied hat länger als 10 Minuten keinen Standort aktualisiert; einmal pro Stale-Phase je Mitglied und Squad. Die Deduplizierung liegt im Speicher/lokalen Zustand des Clients.
- **Deep Link:** Ein Tipp auf eine lokale Benachrichtigung öffnet `squadspot://squad/{squadId}` wie beim Widget.

Payloads enthalten keine Koordinaten und verlassen das Gerät nicht. Android zeigt Hinweise, solange der Prozess bzw. der Foreground-Service läuft; iOS nur bei aktiver App.

## Betrieb, Grenzen und Sicherheit

- **SQL-Tests:** `shared/supabase/tests/run-tests.mjs` führt die Migration in PGlite aus und prüft die Trigger, Grants, RLS, Profilbild-Pfade und Storage-Policies (eigener Ordner, kein Auflisten fremder Dateien), RPCs inklusive `get_squad_members` und `publish_web_location`, Limits, Owner-Übergabe, Kontolöschung (mit Storage-Guard gegen direkte SQL-Löschungen) und Idempotenz.
- **Schreiblast:** Ein bewegter Client ruft `publish_location` etwa alle 10–15 Sekunden auf. Das ist ein einzelnes Upsert pro Nutzer; die RLS-Abfragen betreffen nur die eigene Squad-Blase.
- **Aufräumen:** `expires_at` blendet Standorte nach 24 Stunden sofort aus (RLS). Ein optionaler pg_cron-Job (in der Migration eingerichtet, falls pg_cron verfügbar ist) löscht abgelaufene Zeilen danach.
- **Free-Tarif:** Supabase pausiert Projekte nach 7 Tagen ohne Datenbankanfrage. `.github/workflows/keepalive.yml` sendet täglich einen leichten `profiles`-Select mit dem Publishable/anon key im `apikey`-Header (RLS liefert 0 Zeilen, HTTP 200). Ein pausiertes Projekt lässt sich im Dashboard kostenlos wiederherstellen. Free-Projekte haben keine Backups. Die Web-App liefert Cloudflare Pages im Free-Tarif ohne Kreditkarte aus (500 Builds pro Monat, unbegrenzte Bandbreite für statische Dateien); GitHub bleibt Repository und CI.
- **Rate-Limits:** Supabase Auth hat eigene Grenzen (Registrierung, Passwort-Reset, E-Mail-Versand). Der eingebaute Test-Mailversand liefert nur an Team-Adressen des Supabase-Projekts; für Passwort-Reset-Mails an andere Nutzer muss ein eigener SMTP-Anbieter hinterlegt werden (Authentication → SMTP Settings, z. B. Brevo/Resend mit kostenlosem Kontingent).
- **Fehlerverhalten:** Standort-Uploads und Widget-Refreshes sind „best effort“ und werden beim nächsten Fix bzw. Timer wiederholt. Auth- und Squad-Aktionen zeigen deutsche Fehlermeldungen und blockieren Doppelklicks über einen Pending-Zustand. Ein fehlgeschlagener Upload hinterlässt kein als „live“ markiertes altes Dokument, weil der Status zusätzlich aus `updated_at` berechnet wird.

## Designsystem

`shared/design-tokens/tokens.json` ist die Quelle für Farben, Glas-Deckkraft, Radien, 8-pt-Raster und Typografie. Android (Compose Material 3, `ui/theme/Theme.kt`), iOS (`Core/DesignSystem/DesignSystem.swift`, `Components.swift`) und Web (`apps/web/src/styles.css`, CSS-Variablen mit `prefers-color-scheme`) bilden die Tokens mit denselben Werten ab: Hintergrund `#F7F7F5`/`#0A0A0A`, Surface `#FFFFFF`/`#141414`, Hairline-Border, Primär-/Sekundärtext, ein Live-Akzent (`#00C853`/`#00E676`). Karten sind 20 pt gerundet, Pills 999 pt. Blur entsteht auf Android über `RenderEffect`/Glas-Surfaces, auf iOS über `.ultraThinMaterial` und im Web über `backdrop-filter`.
