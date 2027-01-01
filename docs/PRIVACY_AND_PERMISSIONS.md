# SquadSpot — Datenschutz & Berechtigungen

Dieses Dokument beschreibt, welche Daten SquadSpot verarbeitet, wofür sie gebraucht werden, wie lange sie bleiben und wie Nutzer die Verarbeitung beenden. Es ist eine technische und produktbezogene Grundlage, keine Rechtsberatung; Datenschutzerklärung und Store-Angaben müssen vor Veröffentlichung anwaltlich bzw. rechtlich geprüft werden.

Das Backend ist ein **Supabase**-Projekt (Free-Tarif): Postgres-Datenbank, Supabase Auth (E-Mail/Passwort und optional Google OAuth) und Supabase Realtime. Die Web-App wird als statische Seite über **Cloudflare Pages** ausgeliefert. Es gibt kein Firebase, kein FCM und keine Cloud Functions.

## Welche Daten werden verarbeitet?

| Daten | Zweck | Speicherort | Sichtbar für |
|---|---|---|---|
| UID, E-Mail, Anzeigename, Initialen | Anmeldung, Identität im Squad | `profiles` (Supabase Auth speichert E-Mail und Passwort-Hash) | Eigenes Konto (inkl. E-Mail); Mitglieder gemeinsamer Squads sehen über `get_squad_members` nur Anzeigename und Initialen, niemals die E-Mail |
| Profilbild (optional, nur Web) | Anzeige im Squad (Karte, Mitgliederliste, Kopfzeile) | `profiles.avatar_path` und Supabase Storage, öffentlicher Bucket `avatars` | Mitglieder gemeinsamer Squads; die Bilddatei ist außerdem über die öffentliche Storage-URL mit nicht erratbarer UUID abrufbar, solange sie nicht entfernt wurde |
| Sharing-Modus, Timer-Ende, Präzision, aktive Squad-IDs | Steuerung der Sichtbarkeit und Genauigkeit | `profiles` | Eigenes Konto; Mitglieder gemeinsamer Squads sehen über `get_squad_members` Sharing-Modus, Timer-Ende und Präzision; die Squad-IDs (Invite-Codes anderer Squads) sieht nur das eigene Konto und die RPCs |
| Squad-Name, Owner, Mitgliederliste, Invite-Code | Gruppenverwaltung | `squads` (ID = Invite-Code) | Nur Mitglieder des Squads; Außenstehende sehen keine Squad-Zeilen |
| Standort (Lat/Lng, Genauigkeit, Geschwindigkeit, Richtung, `source` app/web) | Live-Karte und Widget; einmalige Browser-Teilen-Funktion | `locations` | Mitglieder gemeinsamer Squads, nur solange aktiv geteilt wird und `expires_at` nicht abgelaufen ist (App: 24 h, Browser-Einmalteilung: 1 h) |
| Google-Anmeldung (E-Mail, Name, Profil-ID von Google) | Anmeldung ohne Passwort (optional) | Supabase Auth | Nur das eigene Konto; Google erhält die Anfrage zur Anmeldung |
| Akkustand, Ladezustand | Einordnung der Aktualität | `locations` | Mitglieder gemeinsamer Squads, nur solange aktiv geteilt wird |
| Widget-Snapshot | Anzeige auf Home-/Lock-Screen | lokal (DataStore bzw. App Group) | Nur auf dem eigenen Gerät |
| Web-Sitzung (Supabase-Auth-Token) | Anmeldung in der Web-App | Browser-Speicher (`localStorage`) | Nur auf dem eigenen Gerät |

Es gibt keine Werbe-IDs, kein Tracking über Squads hinweg, keine Standorthistorie, keine Push-Tokens und keine Fern-Push-Nachrichten. Hinweise (neues Mitglied, Standort veraltet) erzeugt der Client **lokal** aus den Daten, die er ohnehin lesen darf; sie enthalten keine Koordinaten und werden nicht an Dritte gesendet. Der Abgleich für „Standort veraltet“ läuft vollständig auf dem Gerät (Deduplizierung im Speicher/lokalen Zustand).

## Rechtsgrundlagen und Zweckbindung

- **Vertragserfüllung** (Art. 6 Abs. 1 lit. b DSGVO): Konto, Squad-Mitgliedschaft, Anzeige der Karte.
- **Einwilligung** (Art. 6 Abs. 1 lit. a DSGVO, § 25 TDDDG für Gerätezugriffe): Standortzugriff, Hintergrund-Standort, Benachrichtigungen. Die Einwilligung wird über die Systemdialoge erteilt und kann jederzeit in den Geräteeinstellungen widerrufen werden. Ein Profilbild ist freiwillig und wird nur durch die aktive Auswahl in den Web-Einstellungen hochgeladen; es kann dort jederzeit entfernt werden.
- **Berechtigtes Interesse** (Art. 6 Abs. 1 lit. f DSGVO): Missbrauchs- und Betrugsprävention, Sicherheit der Zugriffsregeln.

Standortdaten werden ausschließlich für die Anzeige innerhalb des eigenen Squads verwendet – nicht für Werbung, Profilbildung, Analytics oder Weitergabe an Dritte.

## Berechtigungen

### Android

| Berechtigung | Wann gefragt | Zweck | Pflicht? |
|---|---|---|---|
| `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` | Schritt 1 im Onboarding, nach Erklärung | Standort auf der Karte, Teilen | Ja für Teilen; die App bleibt ohne Standort nutzbar, zeigt aber keine Live-Pins |
| `ACCESS_BACKGROUND_LOCATION` | Schritt 2, separat | Teilen bei geschlossener App / im Hintergrund | Optional; ohne sie funktioniert Teilen nur bei geöffneter App |
| `POST_NOTIFICATIONS` (Android 13+) | Schritt 3 | Permanente, stille Service-Notification und lokale Hinweise (neues Mitglied, Standort veraltet) | Optional; der Foreground-Service läuft weiter, die Notification wird dann ggf. vom System verwaltet |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION` | Manifest | Standort-Service | Keine Laufzeitabfrage |
| `INTERNET` | Manifest | Verbindung zu Supabase (HTTPS/WSS) | Keine Laufzeitabfrage |
| `RECEIVE_BOOT_COMPLETED` | Manifest | Widget-Refresh nach Neustart | Keine Laufzeitabfrage |

Wichtig:

- Der Standort-Service läuft nur, solange ein Squad existiert und nicht pausiert ist. Pause oder Verlassen des letzten Squads entfernt die Standort-Updates und löscht die Standort-Zeile.
- Die permanente Notification enthält keine Koordinaten. Sie zeigt „Dein Standort wird mit deinen Squads geteilt“ und bietet „Pause“/„Fortsetzen“.
- `ACCESS_BACKGROUND_LOCATION` wird nicht zusammen mit dem Vordergrund-Standort in einem Dialog erzwungen. Android 11+ leitet den Nutzer in die App-Einstellungen („Immer zulassen“), wenn der Dialog nicht direkt erscheint. Die App erklärt das in der UI.
- Auf Samsung-Geräten kann der aggressive Akku-Manager Hintergrundarbeit beenden. Die App weist darauf hin, SquadSpot von der Optimierung auszunehmen; das ist eine Empfehlung, kein Zwang.

### iOS

| Berechtigung / Capability | Wann gefragt | Zweck |
|---|---|---|
| `NSLocationWhenInUseUsageDescription` | Stufe 1 im Onboarding | Standort bei geöffneter App |
| `NSLocationAlwaysAndWhenInUseUsageDescription` | Stufe 2, explizites Upgrade | Standort bei geschlossener App (Significant-Change-Monitoring und Hintergrund-Updates) |
| Mitteilungen (`UNUserNotificationCenter`) | Schritt 3 im Onboarding | Lokale Hinweise (neues Mitglied, Standort veraltet) bei aktiver App |
| Hintergrundmodus `location` | Info.plist | Standort im Hintergrund (nur mit „Immer“) |
| App Group `group.de.ariendev.squadspot` | Entitlement | Widget-Snapshot zwischen App und Extension |

Hinweise:

- Es gibt keine Push-Capability (`aps-environment`) und keinen Hintergrundmodus `remote-notification` mehr. Remote-Push ist entfernt; lokale Hinweise erscheinen nur, solange die App aktiv ist.
- Wenn der Nutzer „Immer“ ablehnt, bleibt „Beim Verwenden der App“ aktiv. Die App zeigt dann einen Hinweis, wie „Immer“ in den Systemeinstellungen aktiviert werden kann, und funktioniert ohne diese Stufe eingeschränkt.
- `showsBackgroundLocationIndicator = true` bleibt aktiv: iOS zeigt bei Hintergrundnutzung den Standortpfeil bzw. die Statusanzeige. Das ist bewusst so und nicht umgehbar.
- Die App startet Standort-Updates nur, wenn ein Profil geladen ist, das Teilen nicht pausiert ist und mindestens ein Squad existiert. Beim Pausieren, Abmelden oder Konto-Löschen werden alle Updates gestoppt.

### Web (`apps/web`)

- Die Web-App fragt nur dann nach dem Standort, wenn der Nutzer ausdrücklich **„Standort einmalig teilen“** anklickt. Dann wird einmalig `navigator.geolocation.getCurrentPosition` synchron im Klick-Gestus aufgerufen (nur so zeigt Safari auf iPadOS den Standortdialog) und die Position über `publish_web_location` gespeichert (`source = 'web'`, Ablauf nach 1 Stunde, kein laufendes Tracking). Ohne Klick nutzt die Web-App keine Geolocation-API. Bei einem Timeout wiederholt die App die Abfrage einmal mit geringerer Genauigkeit; bei verweigertem Zugriff, eingebetteter Vorschau oder Home-Screen-App zeigt sie einen Hinweis samt Anleitung für die Safari-Einstellungen. Sie ändert keine Systemeinstellungen und sendet ohne erfolgreiche Ortung keine Position.
- **Profilbild (Web):** Ein in den Einstellungen gewähltes Bild wird vollständig im Browser quadratisch zugeschnitten, auf 256 px verkleinert, als JPEG kodiert und in den Supabase-Storage-Bucket `avatars` unter `<uid>/<uuid>.jpg` hochgeladen; der Pfad wird in `profiles.avatar_path` gespeichert. Beim Ersetzen oder Entfernen löscht die Web-App die alte Datei (best effort), vor dem Löschen des Kontos entfernt sie die Datei ebenfalls. Der Bucket ist öffentlich lesbar; Schreiben, Auflisten und Löschen sind per Storage-Regel auf den eigenen Ordner `<uid>/` begrenzt, Pfade validiert ein Trigger (max. 2 MB, JPEG/PNG/WebP).
- Anmeldung und Sitzung laufen über `@supabase/supabase-js` (E-Mail/Passwort oder Google OAuth); die Sitzung wird im Browser (`localStorage`) gespeichert, bis der Nutzer sich abmeldet. Sprache und Design werden ebenfalls in `localStorage` gespeichert.
- Die Karte lädt Kacheln von OpenStreetMap (`tile.openstreetmap.org`). Dabei wird die IP-Adresse des Browsers an die OpenStreetMap Foundation übertragen; es werden keine Squad- oder Standortdaten in die Kachel-URLs geschrieben. Die Web-App wird über Cloudflare Pages ausgeliefert.
- Die Web-App kann Squads erstellen, beitreten, umbenennen und verlassen, den Anzeigenamen ändern, das Konto löschen und einmalig den Browser-Standort teilen. Push-Tokens gibt es nicht.
- Für laufendes Live-Teilen brauchen Nutzer weiterhin die Android- oder iOS-App.

## Sichtbarkeit und Aufbewahrung

- **Pause:** „Alle teilen stoppen“ setzt `sharing_mode = "paused"`, löscht die eigene `locations`-Zeile sofort und stoppt die Standort-Pipeline. Andere sehen maximal den Status „Pausiert“, keinen Standort. Die RLS-Regel blendet die Zeile zusätzlich sofort aus, selbst wenn ein Client sie nicht mehr löschen konnte.
- **Timer:** `sharing_mode = "timed"` mit `sharing_paused_until`. Bis dahin gelten dieselben Regeln wie bei Pause. Danach teilt der Client automatisch wieder live, sobald er einen frischen Standort hat.
- **Grobe Präzision:** Koordinaten werden vor dem Upload auf zwei Nachkommastellen gerundet (ca. 1 km) – im Client und nochmals serverseitig in `publish_location`.
- **Ablauf:** Jede Standort-Zeile trägt `expires_at = Schreibzeit + 24 h`. Die RLS-Regel macht sie nach Ablauf sofort unsichtbar; ein optionaler pg_cron-Job löscht sie danach (innerhalb etwa eines Tages). Details: `shared/supabase/SCHEMA.md`.
- **Inaktivität:** Ohne Standort-Update wird ein Mitglied nach 5 Minuten als „Alt“ dargestellt; der Puls-Ring erlischt nach 2 Minuten.
- **Verlassen eines Squads:** Der Nutzer verliert sofort den Lesezugriff auf die Mitglieder des Squads; die Mitglieder verlieren den Zugriff auf sein Profil und seinen Standort, sofern keine weitere gemeinsame Squad-ID besteht. Die RPC `leave_squad` entfernt die Squad-ID aus dem Profil und löscht den Standort, wenn kein Squad mehr übrig ist. Bleibt ein Squad übrig, wird der Standort beim nächsten Upload mit der neuen `squad_ids`-Liste geschrieben.
- **Abmelden (Apps):** Beim Abmelden löschen Android und iOS die eigene `locations`-Zeile (best effort), damit der letzte Standort nicht bis zum Ablauf sichtbar bleibt.
- **Konto löschen:** In den Apps Passwortbestätigung (erneuter Login), in der Web-App Bestätigung durch Eingabe von `LÖSCHEN`/`DELETE` (damit auch Google-Konten ohne Passwort löschen können); die Web-App entfernt vorher das Profilbild über die Storage-API (best effort), danach löscht `delete_my_account`: Squads verlassen (Owner-Übergabe oder Löschung), Standort, Profil und Auth-Konto löschen. Der Vorgang ist nicht umkehrbar.
- **Profilbild:** Bleibt gespeichert, bis der Nutzer es in den Einstellungen entfernt, ersetzt oder das Konto in der Web-App löscht. Solange es gespeichert ist, ist es über die öffentliche Storage-URL abrufbar (siehe Tabelle). Wird ein Konto ausschließlich in einer nativen App gelöscht, nachdem das Profilbild zuvor im Web hochgeladen wurde, bleibt die Datei im Bucket und kann im Supabase-Dashboard entfernt werden.
- **Einmaliges Teilen im Browser:** Die Web-App fragt nur nach Klick auf „Standort einmalig teilen“ über die Browser-Standortabfrage nach der Position und sendet einen einzelnen Fix über `publish_web_location` (Spalte `source = 'web'`, sichtbar für 1 Stunde). Es gibt kein automatisches Update und kein Hintergrund-Tracking im Browser.

## Empfänger und Auftragsverarbeiter

- **Supabase** (Postgres, Auth, Realtime): Auftragsverarbeiter. Bei der Projektanlage die Region wählen (empfohlen: `Central EU (Frankfurt)`, z. B. `eu-central-1`); Supabase ist ein US-Anbieter, die Datenschutzerklärung muss die Übermittlung in Drittländer und die Standardvertragsklauseln des Anbieters benennen. Auth- und Realtime-Dienste können global zugestellt werden.
- **Cloudflare** (Cloudflare Pages): Hosting der Web-App. Beim Aufruf der Seite wird die IP-Adresse an Cloudflare übertragen. Cloudflare ist ein US-Anbieter; die Datenschutzerklärung muss die Übermittlung in Drittländer und die Standardvertragsklauseln benennen.
- **GitHub** (Repository, Actions): Quellcode-Verwaltung und CI-Builds. GitHub Pages wird nicht genutzt.
- **OpenStreetMap-Kachelserver** (Web): Beim Laden der Web-Karte wird die IP-Adresse an den Kachelserver übertragen.
- **Apple Maps / MapKit** (iOS) und **Google Maps** (Android): Kartenanzeige. Beide Dienste erhalten den Kartenausschnitt bzw. Koordinaten zur Darstellung; die jeweiligen Datenschutzbestimmungen gelten zusätzlich.
- Kein Verkauf, kein Teilen mit Werbenetzwerken, keine Datenbroker, kein Push-Dienst.

## Sicherheit

- Die SQL-Migration aktiviert Row-Level-Security auf `profiles`, `squads` und `locations`. `profiles`-Zeilen sind direkt nur für das eigene Konto lesbar (auch Realtime liefert Profiländerungen nur an den Besitzer); Mitglieder gemeinsamer Squads erhalten die öffentlichen Profilfelder über die RPC `get_squad_members()` ohne E-Mail und ohne `active_squad_ids`. Fremde Profile, Squads und Standorte sind ohne gemeinsame Squad-ID nicht lesbar; Details und Testfälle: `shared/supabase/migrations/0001_init.sql` und `shared/supabase/tests/run-tests.mjs`.
- Schreibzugriffe auf Squads, Mitgliedschaften und Standorte laufen ausschließlich über `SECURITY DEFINER`-RPCs mit Eingabeprüfung und Transaktionssperren. Clients haben keine direkten `INSERT/UPDATE`-Rechte auf `profiles` (bis auf wenige freigegebene Spalten inklusive `avatar_path`), `squads` oder `locations`.
- Der Storage-Bucket `avatars` ist öffentlich lesbar. Schreiben, Ersetzen, Auflisten und Löschen sind per Storage-RLS nur im eigenen Ordner `<uid>/` erlaubt, sodass fremde Dateien nicht auflistbar sind; der Profil-Trigger akzeptiert nur Pfade im eigenen Ordner mit erlaubter Bild-Endung. Der Bucket begrenzt Dateien auf 2 MB und die MIME-Typen JPEG, PNG und WebP; der Client verkleinert Bilder vor dem Upload auf 256 px.
- Der Publishable-/anon-Key ist öffentlich (er steckt in Web-App und Apps) und gewährt nur, was die RLS-Regeln erlauben. Der `service_role`-Key bzw. `sb_secret_...` wird nirgends in Clients oder im Repository verwendet.
- Es werden keine Standortkoordinaten in Logs, Analytics oder Hinweis-Texten geschrieben. Squad-IDs/Codes sind als Geheimnis zu behandeln und nicht in Crash-Reports oder Deep-Link-Analytics aufzunehmen.
- Supabase Auth bietet eigene Rate-Limits für Anmeldung, Registrierung und Passwort-Reset. Für einen öffentlichen Start sollten diese geprüft und bei Bedarf verschärft werden (Authentication → Rate Limits). Der Invite-Code hat 36^6 Kombinationen; der Beitritt ist nur über die RPC `join_squad` möglich, Squads sind nicht auflistbar.
- Vor öffentlichem Start: Debug-Logs aus Release-Builds entfernen, SQL-Tests erneut laufen lassen, keine echten Zugangsdaten einchecken.

## Betroffenenrechte und Kontakt

Nutzer können ihre Daten in der App einsehen (Karte, Squads, Einstellungen), berichtigen (Anzeigename über das Profil), löschen (Konto löschen, Squads verlassen, Pause) und Berechtigungen in den Systemeinstellungen widerrufen. Für Auskunftsersuchen jenseits der App-Funktionen braucht der Betreiber eine erreichbare Kontaktadresse in der Datenschutzerklärung. Diese muss vor der Veröffentlichung ergänzt werden.

## Store-Angaben (Auszug)

- **Google Play Data Safety:** Standort (ca. und genau) – erhoben, verschlüsselt übertragen, nicht für Werbung geteilt, Nutzer können die Erhebung stoppen (Pause) und Daten löschen (Konto löschen). Personenbezogene Daten: E-Mail, Name, Nutzer-IDs. Geräte-IDs: keine (kein FCM/keine Werbe-ID). Daten werden nicht mit Dritten zu Werbezwecken geteilt.
- **App Store Privacy Nutrition Labels:** Standort, E-Mail, Name, Nutzer-ID, ggf. Akkustand; Zweck „App-Funktionalität“; Verknüpfung mit dem Nutzer: ja; Tracking: nein. `PrivacyInfo.xcprivacy` ist im App-Target enthalten.
- Beide Stores verlangen eine erreichbare Datenschutz-URL und eine Kontolöschung in der App – letzteres ist umgesetzt.
