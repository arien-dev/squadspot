# SquadSpot — Firestore-Datenvertrag

Gültig für Android und iOS. Beide Clients schreiben und lesen exakt dieselben Feldnamen und Typen. Zeitstempel sind Firestore-`Timestamp`-Werte; Clients schreiben sie mit `serverTimestamp()` (Android: `FieldValue.serverTimestamp()`, iOS: `FieldValue.serverTimestamp()`).

## Grundsätze

- **Dokument-IDs:** `users/{uid}` und `locations/{uid}` nutzen die Firebase-Auth-UID. `squads/{squadId}` nutzt den sechsstelligen Invite-Code als Dokument-ID (`squadId == inviteCode`, Regex `^[A-Z0-9]{6}$`).
- **Keine Listen-Abfragen:** Beide Clients holen Squads, Nutzer und Standorte ausschließlich über bekannte Dokument-IDs. Dadurch kann Firestore jede Anfrage gegen einzelne Dokumente prüfen.
- **Invite-Code als Zugangsschlüssel:** Wer den Code kennt, darf das Squad-Dokument lesen und sich selbst als Mitglied hinzufügen. Codes werden nie über Sammlungsabfragen preisgegeben.
- **Squad-Änderungen sind atomar:** Beitritt, Verlassen und Erstellen schreiben Squad und `users/{uid}.activeSquadIds` in einem Batch. Die Rules prüfen den Endzustand mit `getAfter()`.

## `users/{uid}`

| Feld | Typ | Regeln |
|---|---|---|
| `uid` | String | Gleich der Dokument-ID und `request.auth.uid`; unveränderlich. |
| `displayName` | String | 1–60 Zeichen. |
| `initials` | String | 0–2 Zeichen, Großbuchstaben. |
| `email` | String | Gleich der E-Mail des Auth-Tokens; unveränderlich. |
| `fcmTokens` | Array&lt;String&gt; | Maximal 10 Tokens (Android und iOS). |
| `sharingMode` | `"live" \| "paused" \| "timed"` | `timed` bedeutet: teilen bis `sharingPausedUntil`, danach automatisch wieder live. |
| `sharingPrecision` | `"precise" \| "coarse"` | Grob rundet Koordinaten auf zwei Nachkommastellen. |
| `sharingPausedUntil` | Timestamp \| null | Nur bei `timed` gesetzt, sonst `null`. |
| `activeSquadIds` | Array&lt;String&gt; | Maximal 30 Einträge. Darf pro Schreibvorgang höchstens ein Squad ergänzen, und nur wenn dieses Squad den Nutzer nach dem Batch als Mitglied führt. Entfernen ist jederzeit erlaubt. |
| `createdAt` | Timestamp | Serverzeit; unveränderlich. |
| `updatedAt` | Timestamp | Serverzeit. |

## `squads/{squadId}`

| Feld | Typ | Regeln |
|---|---|---|
| `squadId` | String | 6 Zeichen, `^[A-Z0-9]{6}$`, gleich `inviteCode` und Dokument-ID. |
| `name` | String | 1–60 Zeichen. |
| `inviteCode` | String | Gleich `squadId`. |
| `ownerUid` | String | Immer Mitglied von `memberUids`. |
| `memberUids` | Array&lt;String&gt; | 1–50 Einträge. |
| `createdAt` | Timestamp | Serverzeit; unveränderlich. |

### Erlaubte Squad-Übergänge

- **Erstellen:** Nur der Ersteller, `memberUids == [uid]`, `ownerUid == uid`, Squad-ID gleich Invite-Code.
- **Beitreten:** Nicht-Mitglied, `memberUids` wird exakt um die eigene UID ergänzt, sonst ändert sich nichts.
- **Umbenennen:** Jedes Mitglied, nur Feld `name`.
- **Verlassen:** Eigenes Mitglied entfernen. Ist der Scheidende Owner und bleiben Mitglieder übrig, muss `ownerUid` im selben Schreibvorgang an ein verbleibendes Mitglied übergehen.
- **Löschen:** Nur der Owner und nur, wenn er das letzte Mitglied ist.
- **Lesen:** Mitglieder oder jeder angemeldete Nutzer, der die exakte Squad-ID (= Code) als Dokument-ID nennt. Auflisten ist verboten.

## `locations/{uid}`

| Feld | Typ | Regeln |
|---|---|---|
| `uid` | String | Gleich `request.auth.uid`; unveränderlich. |
| `lat` | Number | −90 bis 90. Bei `coarse` auf zwei Nachkommastellen gerundet. |
| `lng` | Number | −180 bis 180. Bei `coarse` auf zwei Nachkommastellen gerundet. |
| `accuracyMeters` | Number | 0 bis 10000. |
| `speedMps` | Number \| null | 0 bis 150. |
| `heading` | Number \| null | 0 bis 360. |
| `batteryLevel` | Number | 0 bis 100. |
| `isCharging` | Boolean | Ladezustand. |
| `precision` | `"precise" \| "coarse"` | Gleich `users/{uid}.sharingPrecision` zum Schreibzeitpunkt. |
| `sharingMode` | `"live" \| "paused" \| "timed"` | Gleich `users/{uid}.sharingMode` zum Schreibzeitpunkt. |
| `updatedAt` | Timestamp | Serverzeit, Toleranz ±5 Sekunden. |
| `expiresAt` | Timestamp | Zwischen 23 und 25 Stunden nach `request.time`. Empfehlung: `updatedAt + 24 h`. |
| `squadIds` | Array&lt;String&gt; | Gleich `users/{uid}.activeSquadIds` nach dem Batch. Maximal 30 Einträge. |

### Sichtbarkeit eines Standorts

Ein anderer Nutzer darf `locations/{uid}` lesen, wenn alle Bedingungen gelten:

1. `expiresAt` liegt in der Zukunft.
2. Das Ziel teilt gerade aktiv: `sharingMode != "paused"` und bei `timed` ist `sharingPausedUntil` abgelaufen.
3. Der gespeicherte Standort ist nicht als `paused` markiert.
4. `locations.squadIds` und `users/{uid}.activeSquadIds` überschneiden sich mit `activeSquadIds` des Lesers.

Ein Standort ist nach 24 Stunden ohne Aktualisierung unsichtbar, auch wenn der TTL-Löschjob noch nicht gelaufen ist.

## TTL

`locations/{uid}.expiresAt` ist als Firestore-TTL-Feld vorgesehen. Einmalig im Firebase-Projekt aktivieren:

```bash
gcloud firestore fields ttls update expiresAt \
  --collection-group=locations \
  --enable-ttl \
  --project=<PROJECT_ID>
```

Die Rules erzwingen die Sichtbarkeitsgrenze unabhängig davon. Der TTL-Job löscht abgelaufene Dokumente innerhalb von etwa 24 Stunden nach Ablauf.

## Push-Nachrichten (FCM)

Die Clients registrieren FCM-Tokens in `users/{uid}.fcmTokens` (maximal 10) und entfernen ihren Token beim Abmelden. Der Sender liegt als Cloud Functions in `shared/firestore/functions` (TypeScript, Standardregion `europe-west1`) und nutzt das Admin SDK:

| Funktion | Auslöser | Nachricht |
|---|---|---|
| `notifySquadMemberJoined` | Update auf `squads/{squadId}` mit neuen `memberUids` | `squad_member_joined` an die bisherigen Mitglieder (nicht an die neuen). Entfernte Mitglieder verlieren ihren `alertState`-Eintrag. |
| `cleanupSquadAlertState` | Delete auf `squads/{squadId}` | Löscht alle `alertState`-Einträge des Squads. |
| `notifyStaleLocations` | Zeitplan alle 15 Minuten (`Europe/Berlin`) | `squad_location_stale` an die übrigen Mitglieder, wenn ein aktiv teilendes Mitglied länger als 10 Minuten kein Standort-Update hat. Einmal pro Stale-Phase. |
| `sendSquadInvite` | Callable Function (nur Squad-Mitglieder) | `squad_invite` an die Tokens des Kontos mit der übergebenen E-Mail-Adresse. Antwort ist immer `{ ok: true }`. |

Jede Nachricht wird als **Notification + Data** gesendet (Titel/Text für die Systemanzeige, dazu String-Daten). `data.type` ist einer der drei Werte unten. Jede Data-Nutzlast enthält `type`, `squadId`, `title`, `body`; bei `squad_location_stale` zusätzlich `memberUid`, bei `squad_invite` zusätzlich `inviteCode`. Alle Data-Werte sind Strings.

| `data.type` | Bedeutung | Aktion im Client |
|---|---|---|
| `squad_member_joined` | Neues Mitglied in einem Squad. | Widget aktualisieren, Hinweis-Notification (Android) bzw. Banner (iOS) anzeigen. |
| `squad_location_stale` | Mitglied hat länger nicht aktualisiert. | Widget aktualisieren, Hinweis anzeigen. |
| `squad_invite` | Einladung mit `squadId` und `inviteCode`. | Hinweis anzeigen; Deep Link `squadspot://squad/{squadId}`. |

Die Payloads enthalten **keine Standortkoordinaten**. Standorte werden immer direkt aus Firestore gelesen, damit die Rules gelten. Der Sender entfernt Tokens, die FCM mit `messaging/registration-token-not-registered`, `messaging/invalid-registration-token` oder `messaging/invalid-argument` ablehnt, automatisch aus `users/{uid}.fcmTokens`.

Android zeigt System-Benachrichtigungen im Kanal `squadspot_updates` mit dem Icon `ic_stat_location` an (Manifest-Metadaten und Kanalanlage beim App-Start). Ein Tipp öffnet `MainActivity` per URI `squadspot://squad/{squadId}`; bei System-Notifications liest die Activity zusätzlich die Extras `squadId`/`squad_id`.

### `alertState/{squadId}_{memberUid}` (nur Server)

| Feld | Typ | Bedeutung |
|---|---|---|
| `squadId` | String | Squad-ID. |
| `memberUid` | String | Mitglied mit veraltetem Standort. |
| `locationUpdatedAt` | Number | `updatedAt` des Standorts in Millisekunden; verhindert doppelte Hinweise pro Stale-Phase. |
| `notifiedAt` | Timestamp | Serverzeit des letzten Hinweises. |

Die Collection ist durch die Catch-all-Regel vollständig für Clients gesperrt; nur das Admin SDK der Cloud Functions liest und schreibt sie. Wird der Standort wieder frisch, pausiert oder löscht das Mitglied, entfernt die Funktion den Eintrag. Verlässt ein Mitglied den Squad, löscht `notifySquadMemberJoined` den Eintrag; wird der Squad gelöscht, übernimmt `cleanupSquadAlertState`.

## Grenzen und Betriebshinweise

- **Invite-Code-Entropie:** 36^6 ≈ 2,18 Mrd. Kombinationen. Firestore bietet keine eingebaute Ratenbegrenzung für `get`-Aufrufe. Für höhere Sicherheit vor Produktionsstart App Check aktivieren. Der Callable-Endpunkt `sendSquadInvite` existiert für Einladungen per E-Mail; der Beitritt läuft weiterhin direkt über Invite-Code und Rules.
- **Squad-ID gleich Code:** Wer die Squad-ID bereits kennt, kennt den Code. Das ist beabsichtigt, weil beide dasselbe Geheimnis sind. Squad-IDs dürfen nicht in Logs oder Analytics erscheinen.
- **Schreiblast:** Jedes Standort-Update schreibt ein Dokument. Firestore begrenzt Schreibvorgänge pro Dokument auf etwa eine pro Sekunde; das bewegte Intervall von 10–15 Sekunden liegt deutlich darunter.
- **Indexe:** Es werden keine zusammengesetzten Indexe benötigt, weil alle Zugriffe Dokument-IDs verwenden.
