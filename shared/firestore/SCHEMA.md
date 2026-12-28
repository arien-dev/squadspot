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

## Push-Nachrichten (FCM-Datenvertrag)

Der Client registriert FCM-Tokens in `users/{uid}.fcmTokens`. Das Senden übernimmt ein vertrauenswürdiger Backend-Dienst mit Firebase-Admin-Rechten; im Repository ist bewusst kein Cloud-Function-Deployment enthalten. Vorgesehene Daten-Nachrichten:

| `data.type` | Bedeutung | Empfohlene Aktion im Client |
|---|---|---|
| `squad_member_joined` | Neues Mitglied in einem Squad. | Widget aktualisieren, optionale lokale Hinweis-Notification. |
| `squad_location_stale` | Mitglied hat länger nicht aktualisiert. | Widget aktualisieren. |
| `squad_invite` | Einladung mit `squadId` und `inviteCode`. | Lokale Hinweis-Notification; Deep Link `squadspot://squad/{squadId}`. |

Die Notification-Payloads enthalten keine Standortkoordinaten. Standorte werden immer direkt aus Firestore gelesen, damit die Rules gelten.

## Grenzen und Betriebshinweise

- **Invite-Code-Entropie:** 36^6 ≈ 2,18 Mrd. Kombinationen. Firestore bietet keine eingebaute Ratenbegrenzung für `get`-Aufrufe. Für höhere Sicherheit vor Produktionsstart App Check aktivieren oder einen Callable-Function-Join ergänzen.
- **Squad-ID gleich Code:** Wer die Squad-ID bereits kennt, kennt den Code. Das ist beabsichtigt, weil beide dasselbe Geheimnis sind. Squad-IDs dürfen nicht in Logs oder Analytics erscheinen.
- **Schreiblast:** Jedes Standort-Update schreibt ein Dokument. Firestore begrenzt Schreibvorgänge pro Dokument auf etwa eine pro Sekunde; das bewegte Intervall von 10–15 Sekunden liegt deutlich darunter.
- **Indexe:** Es werden keine zusammengesetzten Indexe benötigt, weil alle Zugriffe Dokument-IDs verwenden.
