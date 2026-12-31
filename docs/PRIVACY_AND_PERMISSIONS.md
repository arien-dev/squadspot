# SquadSpot — Datenschutz & Berechtigungen

Dieses Dokument beschreibt, welche Daten SquadSpot verarbeitet, wofür sie gebraucht werden, wie lange sie bleiben und wie Nutzer die Verarbeitung beenden. Es ist eine technische und produktbezogene Grundlage, keine Rechtsberatung; Datenschutzerklärung und Store-Angaben müssen vor Veröffentlichung anwaltlich bzw. rechtlich geprüft werden.

## Welche Daten werden verarbeitet?

| Daten | Zweck | Speicherort | Sichtbar für |
|---|---|---|---|
| UID, E-Mail, Anzeigename, Initialen | Anmeldung, Identität im Squad | `users/{uid}` | Eigenes Konto; Mitglieder gemeinsamer Squads sehen Name und Initialen |
| FCM-Token | Push-Hinweise | `users/{uid}.fcmTokens` | Eigenes Konto (Rules: nur der Nutzer selbst schreibt/liest Tokens) |
| Push-Nachrichtentext (Anzeigename, Squad-Name, ggf. Alter des Standorts) | Hinweis bei neuem Mitglied, veraltetem Standort oder Einladung | FCM / APNs, auf dem Empfängergerät | Empfängergerät inkl. Sperrbildschirm; Google Firebase Cloud Messaging, Apple APNs |
| Server-Metadaten für Stale-Hinweise: Squad-ID, Mitglieds-UID, Standort-Update-Zeit, Hinweiszeit | Einmalige Benachrichtigung bei veraltetem Standort | `alertState/{squadId}_{memberUid}` (Firestore, nur Server) | Nur Cloud Functions (Admin SDK); für Clients komplett gesperrt |
| Sharing-Modus, Timer-Ende, Präzision | Steuerung der Sichtbarkeit und Genauigkeit | `users/{uid}` | Mitglieder gemeinsamer Squads (Rules erlauben das Lesen des Profils) |
| Squad-Name, Owner, Mitgliederliste, Invite-Code | Gruppenverwaltung | `squads/{squadId}` | Mitglieder und Inhaber des Codes |
| Standort (Lat/Lng, Genauigkeit, Geschwindigkeit, Richtung) | Live-Karte und Widget | `locations/{uid}` | Mitglieder gemeinsamer Squads, nur solange aktiv geteilt wird |
| Akkustand, Ladezustand | Einordnung der Aktualität | `locations/{uid}` | Mitglieder gemeinsamer Squads, nur solange aktiv geteilt wird |
| Widget-Snapshot | Anzeige auf Home-/Lock-Screen | lokal (DataStore bzw. App Group) | Nur auf dem eigenen Gerät |
| Web-Sitzung (Firebase-Auth-ID-Token) | Anmeldung in der Web-App | Browser-Speicher (IndexedDB/localStorage) | Nur auf dem eigenen Gerät |

Es gibt keine Werbe-IDs, kein Tracking über Squads hinweg, keine Standorthistorie und keine Übertragung von Koordinaten über Push-Nachrichten. Push-Texte werden über Google FCM und bei iOS über Apple APNs zugestellt und können auf dem Sperrbildschirm sichtbar sein; Nutzer können Benachrichtigungen in den Systemeinstellungen abschalten. Der Sender entfernt ungültige FCM-Tokens automatisch; `alertState`-Einträge werden gelöscht, sobald der Standort wieder frisch ist, das Mitglied pausiert, den Squad verlässt oder der Squad gelöscht wird.

## Rechtsgrundlagen und Zweckbindung

- **Vertragserfüllung** (Art. 6 Abs. 1 lit. b DSGVO): Konto, Squad-Mitgliedschaft, Anzeige der Karte.
- **Einwilligung** (Art. 6 Abs. 1 lit. a DSGVO, § 25 TDDDG für Gerätezugriffe): Standortzugriff, Hintergrund-Standort, Benachrichtigungen. Die Einwilligung wird über die Systemdialoge erteilt und kann jederzeit in den Geräteeinstellungen widerrufen werden.
- **Berechtigtes Interesse** (Art. 6 Abs. 1 lit. f DSGVO): Missbrauchs- und Betrugsprävention, Sicherheit der Rules.

Standortdaten werden ausschließlich für die Anzeige innerhalb des eigenen Squads verwendet – nicht für Werbung, Profilbildung, Analytics oder Weitergabe an Dritte.

## Berechtigungen

### Android

| Berechtigung | Wann gefragt | Zweck | Pflicht? |
|---|---|---|---|
| `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` | Schritt 1 im Onboarding, nach Erklärung | Standort auf der Karte, Teilen | Ja für Teilen; die App bleibt ohne Standort nutzbar, zeigt aber keine Live-Pins |
| `ACCESS_BACKGROUND_LOCATION` | Schritt 2, separat | Teilen bei geschlossener App / im Hintergrund | Optional; ohne sie funktioniert Teilen nur bei geöffneter App |
| `POST_NOTIFICATIONS` (Android 13+) | Schritt 3 | Permanente, stille Service-Notification und optionaler Pause-Hinweis | Optional; der Foreground-Service läuft auch ohne sichtbare Erlaubnis weiter, die Notification wird dann ggf. vom System verwaltet |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION` | Manifest | Standort-Service | Keine Laufzeitabfrage |
| `INTERNET` | Manifest | Firebase | Keine Laufzeitabfrage |
| `RECEIVE_BOOT_COMPLETED` | Manifest | Widget-Refresh nach Neustart | Keine Laufzeitabfrage |

Wichtig:

- Der Standort-Service läuft nur, solange ein Squad existiert und nicht pausiert ist. Pause oder Verlassen des letzten Squads entfernt die Standort-Updates und löscht das Standort-Dokument.
- Die permanente Notification enthält keine Koordinaten. Sie zeigt „Dein Standort wird mit deinen Squads geteilt“ und bietet „Pause“/„Fortsetzen“.
- `ACCESS_BACKGROUND_LOCATION` wird nicht zusammen mit dem Vordergrund-Standort in einem Dialog erzwungen. Android 11+ leitet den Nutzer in die App-Einstellungen („Immer zulassen“), wenn der Dialog nicht direkt erscheint. Die App erklärt das in der UI.
- Auf Samsung-Geräten kann der aggressive Akku-Manager Hintergrundarbeit beenden. Die App weist darauf hin, SquadSpot von der Optimierung auszunehmen; das ist eine Empfehlung, kein Zwang.

### iOS

| Berechtigung / Capability | Wann gefragt | Zweck |
|---|---|---|
| `NSLocationWhenInUseUsageDescription` | Stufe 1 im Onboarding | Standort bei geöffneter App |
| `NSLocationAlwaysAndWhenInUseUsageDescription` | Stufe 2, explizites Upgrade | Standort bei geschlossener App (Significant-Change-Monitoring und Hintergrund-Updates) |
| Mitteilungen (`UNUserNotificationCenter`) | Schritt 3 im Onboarding | Dezenter Hinweis und Squad-Updates |
| Push (`aps-environment`, `UIBackgroundModes: remote-notification`) | System, nach Mitteilungs-Erlaubnis | FCM-Token und Daten-Nachrichten |
| Hintergrundmodus `location` | Info.plist | Standort im Hintergrund (nur mit „Immer“) |
| App Group `group.de.ariendev.squadspot` | Entitlement | Widget-Snapshot zwischen App und Extension |

Hinweise:

- Wenn der Nutzer „Immer“ ablehnt, bleibt „Beim Verwenden der App“ aktiv. Die App zeigt dann einen Hinweis, wie „Immer“ in den Systemeinstellungen aktiviert werden kann, und funktioniert ohne diese Stufe eingeschränkt.
- `showsBackgroundLocationIndicator = true` bleibt aktiv: iOS zeigt bei Hintergrundnutzung den Standortpfeil bzw. die Statusanzeige. Das ist bewusst so und nicht umgehbar.
- Die App startet Standort-Updates nur, wenn ein Profil geladen ist, das Teilen nicht pausiert ist und mindestens ein Squad existiert. Beim Pausieren, Abmelden oder Konto-Löschen werden alle Updates gestoppt.

### Web (`apps/web`)

- Die Web-App fordert **keine** Standortberechtigung an und nutzt keine Geolocation-API. Sie schreibt keine `locations/{uid}`-Dokumente und keine FCM-Tokens. Sie liest nur Profile, Squads und Standorte, die die Rules für das angemeldete Konto freigeben.
- Anmeldung und Sitzung laufen über das Firebase JS SDK (E-Mail/Passwort); die Sitzung wird im Browser gespeichert, bis der Nutzer sich abmeldet.
- Die Karte lädt Kacheln von OpenStreetMap (`tile.openstreetmap.org`). Dabei wird die IP-Adresse des Browsers an die OpenStreetMap Foundation übertragen; es werden keine Squad- oder Standortdaten in die Kachel-URLs geschrieben. Die Seite wird optional über Firebase Hosting ausgeliefert.
- Zum Teilen des eigenen Standorts müssen Nutzer die Android- oder iOS-App verwenden.

## Sichtbarkeit und Aufbewahrung

- **Pause:** „Alle teilen stoppen“ setzt `sharingMode = "paused"`, löscht `locations/{uid}` sofort und stoppt die Standort-Pipeline. Andere sehen maximal den Status „Pausiert“, keinen Standort.
- **Timer:** `sharingMode = "timed"` mit `sharingPausedUntil`. Bis dahin gelten dieselben Regeln wie bei Pause. Danach teilt der Client automatisch wieder live, sobald er einen frischen Standort hat.
- **Grobe Präzision:** Koordinaten werden vor dem Upload auf zwei Nachkommastellen gerundet (ca. 1 km). Das betrifft Karte und Widget gleichermaßen.
- **TTL:** Jeder Standort trägt `expiresAt = Schreibzeit + 24 h`. Die Rules machen ihn nach Ablauf sofort unsichtbar; der Firestore-TTL-Job löscht das Dokument danach innerhalb von etwa 24 Stunden. Einmalige Einrichtung: siehe `SCHEMA.md` / `README.md`.
- **Inaktivität:** Ohne Standort-Update wird ein Mitglied nach 5 Minuten als „Alt“ dargestellt; der Puls-Ring erlischt nach 2 Minuten.
- **Verlassen eines Squads:** Der Nutzer verliert sofort den Lesezugriff auf die Mitglieder des Squads; die Mitglieder verlieren den Zugriff auf sein Profil und seinen Standort, sofern keine weitere gemeinsame Squad-ID besteht. Der eigene Standort wird beim nächsten Client-Zyklus mit der neuen `activeSquadIds` neu geschrieben oder gelöscht.
- **Konto löschen:** Re-Authentifizierung mit Passwort, Squads verlassen (Owner-Übergabe oder Löschung), Standort und Profil löschen, Auth-Account löschen. Der Vorgang ist nicht umkehrbar.

## Empfänger und Auftragsverarbeiter

- **Google Firebase / Google Cloud** (Authentication, Firestore, Cloud Messaging, Cloud Functions als Push-Sender in der Region `europe-west1` oder per `FUNCTIONS_REGION`, ggf. Maps): Auftragsverarbeiter. Region der Firestore-Datenbank bei der Projektanlage wählen (z. B. `europe-west`). Firebase Auth und FCM sind globale Dienste; die Datenschutzerklärung muss die Übermittlung in Drittländer und die Standardvertragsklauseln des Anbieters benennen.
- **Apple Push Notification service** (iOS): Zustellung von Push-Nachrichten. Der APNs-Schlüssel wird in Firebase hinterlegt.
- **Apple Maps / MapKit** (iOS) und **Google Maps** (Android): Kartenanzeige. Beide Dienste erhalten den Kartenausschnitt bzw. Koordinaten zur Darstellung; die jeweiligen Datenschutzbestimmungen gelten zusätzlich.
- **OpenStreetMap-Kachelserver** (Web) und **Firebase Hosting** (Web-Auslieferung): Beim Laden der Web-Karte wird die IP-Adresse an den Kachelserver übertragen; Firestore und Auth laufen weiterhin über Google Firebase.
- Kein Verkauf, kein Teilen mit Werbenetzwerken, keine Datenbroker.

## Sicherheit

- Firestore Security Rules verbieten standardmäßig alles. Lesen und Schreiben sind nur im beschriebenen Umfang möglich. Details und Testfälle: `shared/firestore/firestore.rules`, `shared/firestore/tests/rules.test.mjs`.
- Es werden keine Standortkoordinaten in Logs, Analytics oder Push-Payloads geschrieben. Squad-IDs/Codes sind als Geheimnis zu behandeln und nicht in Crash-Reports oder Deep-Link-Analytics aufzunehmen. Die Cloud Functions protokollieren nur Zähler (Empfänger, Erfolge), keine Squad-IDs, Tokens oder Koordinaten.
- FCM-Tokens sind personenbezogene Zugangsdaten; sie werden beim Abmelden entfernt, auf 10 pro Nutzer begrenzt und bei ungültigen Tokens vom Sender aus dem Profil gelöscht.
- `alertState` ist eine reine Server-Collection und durch die Catch-all-Regel für alle Clients gesperrt. Die Security Rules erlauben weiterhin nur die dokumentierten Zugriffe auf `users`, `squads` und `locations`.
- Vor öffentlichem Start: Firebase App Check aktivieren, API-Keys auf Paket/Bundle und SHA-1/Team-ID beschränken, Debug-Logs aus Release-Builds entfernen, Firestore-Regeln erneut testen.

## Betroffenenrechte und Kontakt

Nutzer können ihre Daten in der App einsehen (Karte, Squads, Einstellungen), berichtigen (Anzeigename über das Profil), löschen (Konto löschen, Squads verlassen, Pause) und Berechtigungen in den Systemeinstellungen widerrufen. Für Auskunftsersuchen jenseits der App-Funktionen braucht der Betreiber eine erreichbare Kontaktadresse in der Datenschutzerklärung. Diese muss vor der Veröffentlichung ergänzt werden.

## Store-Angaben (Auszug)

- **Google Play Data Safety:** Standort (ca. und genau) – erhoben, verschlüsselt übertragen, nicht für Werbung geteilt, Nutzer können die Erhebung stoppen (Pause) und Daten löschen (Konto löschen). Personenbezogene Daten: E-Mail, Name, Nutzer-IDs. Geräte-IDs: FCM-Token. Daten werden nicht mit Dritten zu Werbezwecken geteilt.
- **App Store Privacy Nutrition Labels:** Standort, E-Mail, Name, Nutzer-ID, Geräte-ID (FCM), ggf. Akkustand; Zweck „App-Funktionalität“; Verknüpfung mit dem Nutzer: ja; Tracking: nein. `PrivacyInfo.xcprivacy` ist im App-Target enthalten.
- Beide Stores verlangen eine erreichbare Datenschutz-URL und eine Kontolöschung in der App – letzteres ist umgesetzt.
