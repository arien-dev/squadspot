# SquadSpot – Supabase einrichten (kostenlos, nur iPad/iPhone)

Diese Anleitung richtet das komplette Backend und die Web-App ein. Du brauchst **keinen PC, kein Terminal und keine Kreditkarte**. Alles läuft in Safari auf dem iPad oder iPhone. Das iPad ist bequemer: Tippe auf **aA → Websiteversion anfordern**, dann ist die Oberfläche übersichtlicher.

SquadSpot nutzt **Supabase Free**. Es gibt keine Kreditkarte, kein „Pay as you go“ und keine automatische Abrechnung. Wird ein Gratis-Kontingent überschritten, begrenzt Supabase den Dienst, statt Geld zu verlangen.

## Was du vorher brauchst

- Ein Google- oder GitHub-Konto für Supabase (Anmeldung per E-Mail oder GitHub).
- Zugriff auf das GitHub-Repository `arien-dev/squadspot` (oder deinen Fork) im Browser.
- Etwa 15–30 Minuten Zeit.

## Was Supabase im Free-Tarif bietet (und was du wissen musst)

| Punkt | Free-Tarif |
|---|---|
| Kosten | 0 €, keine Kreditkarte, kein Zahlungsmittel |
| Datenbank | 500 MB Postgres |
| Auth | E-Mail/Passwort, 50.000 monatlich aktive Nutzer |
| Realtime | 200 gleichzeitige Verbindungen, 200.000 Nachrichten pro Tag / 2 Mio. pro Monat |
| Pausieren | Nach 7 Tagen ohne Datenbank-Anfrage pausiert das Projekt |
| Backups | Keine (Free-Tarif) |
| Anzahl Projekte | 2 gleichzeitig |

Die genauen Zahlen können sich ändern; prüfe sie bei Bedarf auf `supabase.com/pricing`. Für einen Freundeskreis reichen die Kontingente weit aus.

- **Pausieren:** Die mitgelieferte GitHub-Action `keepalive.yml` schickt einmal täglich eine winzige Leseanfrage, damit das Projekt nicht pausiert. Falls es doch pausiert (z. B. weil GitHub monatelang keine Aktivität gesehen hat): Supabase-Dashboard öffnen → im Projektbanner **Restore project** tippen. Das ist kostenlos und dauert ein paar Minuten. Danach in GitHub unter **Actions → Supabase Keep-Alive → Run workflow** den Ping wieder starten.
- **Backups:** Im Free-Tarif gibt es keine automatischen Backups. Für einen Freundeskreis ist das in Ordnung; lösche das Projekt nicht versehentlich.

---

## Schritt 1: Supabase-Projekt anlegen

1. Öffne in Safari `https://supabase.com/dashboard` und melde dich an (GitHub- oder E-Mail-Login).
2. Tippe auf **New project**.
3. Wähle eine Organisation (bei Bedarf „New organization“ mit kostenlosem Tarif).
4. **Project name:** `squadspot`
5. **Database Password:** ein starkes Passwort wählen und im Passwort-Manager speichern. Du brauchst es selten, aber ohne es kommst du nicht mehr an die Datenbank.
6. **Region:** `Central EU (Frankfurt)` (gut für Deutschland; die Region ist später nicht änderbar).
7. **Create new project** und 1–3 Minuten warten, bis das Projekt bereit ist.

Du landest im Projekt-Dashboard. Die Adresse in Safari sieht etwa so aus:
`https://supabase.com/dashboard/project/abcdefghijklmnop`

---

## Schritt 2: Datenbank, Regeln und Funktionen anlegen

Die gesamte Logik steckt in einer einzigen SQL-Datei: Tabellen, Trigger, Row-Level-Security-Regeln, RPC-Funktionen und die Realtime-Publikation.

1. Öffne auf dem iPad/iPhone die Datei auf GitHub:
   `https://github.com/arien-dev/squadspot/blob/main/shared/supabase/migrations/0001_init.sql`
2. Tippe oben rechts auf **Raw** (bzw. das Rohdatei-Symbol), sodass nur der SQL-Text zu sehen ist.
3. Alles markieren und kopieren: lange auf den Text tippen → **Alles auswählen** → **Kopieren**.
4. Im Supabase-Dashboard links auf **SQL Editor** tippen → **New query**.
5. Den kopierten Text in das Editorfeld einfügen (lange tippen → **Einsetzen**). Der Text ist lang; das ist normal.
6. **Run** tippen (grüner Knopf, ggf. „Run“-Symbol). Warte einige Sekunden.

Erwartetes Ergebnis: **„Success. No rows returned“**.

Kontrolle: Links unter **Table Editor** sollten jetzt die Tabellen `profiles`, `squads` und `locations` erscheinen.

> Die Migration ist wiederholbar. Du kannst sie jederzeit erneut ausführen, ohne Daten zu verlieren. Wenn beim ersten Lauf etwas fehlschlägt (z. B. weil du nur einen Teil eingefügt hast), kopiere die Datei erneut vollständig und führe sie noch einmal aus.

### Optional: abgelaufene Standorte automatisch löschen (pg_cron)

Standorte werden nach 24 Stunden **automatisch ausgeblendet** (durch die Sicherheitsregeln). Zum Löschen der alten Zeilen gibt es einen Aufräumjob:

1. Im Dashboard links auf **Database → Extensions**.
2. Nach `pg_cron` suchen und **Enable** tippen.
3. Die SQL-Migration aus Schritt 2 noch einmal komplett ausführen. Jetzt wird der stündliche Aufräumjob eingerichtet.

Wenn du das überspringst, funktioniert die App trotzdem; alte Zeilen bleiben dann nur in der Datenbank liegen (wenige Kilobyte).

---

## Schritt 3: Anmeldung einstellen

1. Links auf **Authentication** → **Sign In / Providers** (je nach Version „Providers“).
2. Bei **Email**:
   - **Enable Email provider** einschalten.
   - **Confirm email** ausschalten. Wichtig: Sonst bekommt die App nach der Registrierung keine Sitzung und zeigt einen Hinweis.
   - Speichern.
3. Links auf **Authentication → URL Configuration**:
   - **Site URL:** `https://<dein-github-name>.github.io/squadspot/`  
     (Beispiel: `https://arien-dev.github.io/squadspot/`). Ersetze `<dein-github-name>` durch deinen GitHub-Namen. Die Adresse muss auf `/` enden.
   - **Redirect URLs:** nacheinander hinzufügen:
     - `https://<dein-github-name>.github.io/squadspot/**`
     - `http://localhost:3000/**` (nur nötig, wenn du die Web-App später lokal startest)
   - Speichern.

Wozu das gut ist: Der Link in der „Passwort vergessen“-E-Mail öffnet die Web-App. Dort erscheint dann das Formular **„Neues Passwort“**. Die Android- und iOS-App nutzen dieselbe Seite zum Zurücksetzen.

> **E-Mail-Versand:** Supabase nutzt standardmäßig einen Test-Mailversand, der stark begrenzt ist (wenige Mails pro Stunde). Für einen Freundeskreis reicht das. Wenn später zuverlässig Mails ankommen sollen, kannst du unter **Authentication → SMTP Settings** einen eigenen SMTP-Anbieter mit kostenlosem Kontingent eintragen (z. B. Brevo oder Resend). Das ist optional.

---

## Schritt 4: API-Werte holen

1. Im Dashboard unten links auf das **Zahnrad → Project Settings**.
2. Links **API** wählen.
3. Notiere dir zwei Werte:
   - **Project URL** – sieht aus wie `https://abcdefghijklmnop.supabase.co`
   - **anon public** (unter „Project API keys“ bzw. im Reiter **Legacy anon, service_role API keys**) – ein langer Text, der mit `eyJ...` beginnt.  
     Wichtig: Für `SUPABASE_ANON_KEY` diesen `eyJ...`-Schlüssel verwenden. Die neueren `sb_publishable_...`-Schlüssel funktionieren zwar in der Web-App, sind mit den mobilen Supabase-Bibliotheken (Android/iOS) aber nicht getestet.
4. Diese zwei Werte sind **öffentlich**. Sie dürfen in der Web-App und in der App stecken; die Sicherheitsregeln (RLS) schützen die Daten.

> **Niemals** den **service_role**-Key (oder `secret`-Key) in eine App, eine Webseite, ein GitHub-Variable oder eine Nachricht kopieren. Der umgeht alle Sicherheitsregeln. SquadSpot braucht ihn nirgends.

---

## Schritt 5: GitHub konfigurieren (Web-App und Apps)

### 5a. Repository-Variablen anlegen

1. Öffne das Repository auf GitHub im Browser: `https://github.com/arien-dev/squadspot`.
2. Tippe auf **Settings → Secrets and variables → Actions**.
3. Wechsle auf den Reiter **Variables** (nicht „Secrets“).
4. **New repository variable**:
   - Name: `SUPABASE_URL` – Value: deine Project URL
   - Name: `SUPABASE_ANON_KEY` – Value: dein anon public key
   - Optional (nur für Android-Karte): Name `MAPS_API_KEY` – Value: dein Google-Maps-API-Key (siehe unten)
5. Speichern.

Die Workflows lesen diese Variablen automatisch aus. Deshalb musst du keine Geheimnisse ins Repository schreiben.

### 5b. GitHub Pages für die Web-App einschalten

1. Im Repository **Settings → Pages**.
2. Unter **Build and deployment → Source** die Option **GitHub Actions** wählen (nicht „Deploy from a branch“).
3. Fertig – die Web-App wird beim nächsten Lauf von „Web CI“ automatisch veröffentlicht.

### 5c. Web-App veröffentlichen

1. Im Repository **Actions** öffnen.
2. Links **Web CI** wählen → **Run workflow** → Branch `main` → **Run workflow**.
3. Nach etwa 1–2 Minuten ist der Lauf grün. Die Seite ist erreichbar unter:
   `https://<dein-github-name>.github.io/squadspot/`
4. Öffne die Adresse in Safari. Du solltest die Anmeldeseite mit „Wo ist dein Squad?“ sehen.

Ab jetzt wird die Web-App bei jedem Push auf `main` automatisch neu gebaut und veröffentlicht. Wenn du nur die Supabase-Variablen änderst, starte **Web CI** einfach erneut über **Run workflow**.

**Ohne Variablen** baut die Web-App trotzdem und zeigt die Seite „Noch nicht mit Supabase verbunden“. Das ist der Hinweis, dass `SUPABASE_URL`/`SUPABASE_ANON_KEY` fehlen oder der Workflow vor dem Anlegen der Variablen lief.

### 5d. Keep-Alive-Ping starten

1. **Actions → Supabase Keep-Alive → Run workflow**.
2. Der Lauf sollte grün sein und `Supabase response: HTTP 200` zeigen. Damit pingt GitHub die Datenbank ab jetzt täglich.

---

## Schritt 6: Testen

1. Öffne die Web-App (`https://<dein-github-name>.github.io/squadspot/`).
2. Tippe auf **Registrieren**, gib Anzeigename, E-Mail und ein Passwort mit mindestens 8 Zeichen ein → **Konto erstellen**. Du landest direkt auf der Karte.
3. Erstelle einen Squad (z. B. „Freitagsrunde“). Der 6-stellige Code wird angezeigt; mit „Kopieren“ in die Zwischenablage.
4. Öffne die Web-App in einem privaten Tab (oder einem anderen Browser) und registriere ein zweites Konto. Tippe auf **Beitreten**, gib den Code ein → beide Konten sehen sich in der Mitgliederliste.
5. Melde dich ab und wieder an; teste „Passwort vergessen?“:
   - E-Mail eingeben → „Passwort vergessen?“ → Postfach prüfen.
   - Link antippen → die Web-App öffnet sich mit **„Neues Passwort“** → neues Passwort speichern → du bist angemeldet.
   - Kommt keine Mail: Rate-Limit abwarten oder SMTP unter Authentication → SMTP Settings hinterlegen.

### Optional: Android-App bauen und installieren

1. **Google Maps (optional):** Die Karte in der Android-App braucht einen Google-Maps-API-Key. In der Google Cloud Console ein Projekt anlegen, „Maps SDK for Android“ aktivieren, API-Key erstellen und auf Paket `de.ariendev.squadspot` + SHA-1 beschränken. Ohne Key startet die App, die Karte bleibt aber leer.
2. Lege den Key als GitHub-Variable `MAPS_API_KEY` an (wie in 5a).
3. **Actions → Android CI → Run workflow** (Branch `main`). Nach einigen Minuten ist der Lauf grün; unter **Artifacts** liegt `squadspot-android-debug` als ZIP mit der APK.
4. Am einfachsten lädst du das Artifact direkt auf dem Android-Handy herunter (GitHub im Browser öffnen → Actions → Lauf → Artifact antippen → ZIP entpacken → APK antippen → Installation aus dieser Quelle erlauben). Alternativ auf dem iPad herunterladen, in der Dateien-App entpacken und auf das Android-Gerät übertragen.
5. In der App registrieren oder anmelden (dasselbe Konto wie im Web funktioniert), Squad erstellen/beitreten, Standort teilen erlauben. Der Standort erscheint in der Web-App und auf anderen Geräten.

### iOS-App

Die iOS-App wird in der CI ohne Signierung gebaut (nur als Kompilierprüfung). Um sie auf einem echten iPhone zu installieren, brauchst du einen Mac oder einen Cloud-Mac mit Xcode 16.3+, XcodeGen und eine Apple-ID (kostenlose Entwickler-Signierung für 7 Tage). Die Anleitung zum lokalen Build steht im README. In `apps/ios/SquadSpot/Core/Config/SupabaseConfig.swift` trägst du Project URL und anon key ein (die CI erledigt das automatisch aus den Repository-Variablen).

---

## Wie es weitergeht

- **Neues Projekt, gleiche Schritte:** Du kannst die SQL-Datei jederzeit in einem weiteren Supabase-Projekt ausführen und die Variablen in einem Fork anpassen.
- **Lokal entwickeln (mit PC/Mac):**
  - Web: `apps/web/.env.local` mit `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY`, dann `npm ci && npm run dev`.
  - Android: `SUPABASE_URL` und `SUPABASE_ANON_KEY` als Gradle-Property oder Umgebungsvariable.
  - iOS: Werte in `SupabaseConfig.swift` eintragen.
  - SQL-Tests: `cd shared/supabase/tests && npm ci && npm test`.
- **Sicherheit:** Die Row-Level-Security-Regeln sind in der Migration fest verdrahtet. Ändere sie nicht in der Supabase-Oberfläche, ohne die Regeln im Repository anzupassen. Der anon key ist öffentlich; der service_role-Key bleibt geheim.
- **Grenzen:** Remote-Push (FCM/APNs) ist absichtlich nicht enthalten. Android zeigt lokale Hinweise, solange der Standort-Service läuft; iOS zeigt lokale Hinweise nur bei geöffneter App. Widgets funktionieren ohne Push. Standort teilen geht nur in den nativen Apps, nie im Browser.

## Fehlerbehebung

| Problem | Ursache / Lösung |
|---|---|
| Web zeigt „Noch nicht mit Supabase verbunden“ | `SUPABASE_URL`/`SUPABASE_ANON_KEY` fehlen oder der Workflow lief vor dem Anlegen. Variablen prüfen, **Actions → Web CI → Run workflow**. |
| Nach Registrierung: „Konto erstellt. Bestätige die E-Mail-Adresse …“ | **Confirm email** ist noch an. Authentication → Sign In / Providers → Email → Confirm email ausschalten → speichern. Die E-Mail kann trotzdem bestätigt werden; danach Anmeldung möglich. |
| „Diese E-Mail-Adresse wird bereits verwendet.“ | Konto existiert schon. Anmelden oder anderes Konto verwenden. |
| „Keine Berechtigung …“ oder Datenbankfehler | Migration wurde nicht (vollständig) ausgeführt. SQL-Datei komplett kopieren und erneut im SQL Editor ausführen. |
| Passwort-Reset-Mail kommt nicht an | Supabase-Testversand ist stark limitiert. Ein paar Minuten warten; für zuverlässigen Versand SMTP unter Authentication → SMTP Settings eintragen. |
| Web lädt, aber Anmeldung sagt „Der Link ist ungültig oder abgelaufen“ | Der Reset-Link wurde schon benutzt oder ist abgelaufen. Neuen Link anfordern. |
| Projekt pausiert (Dashboard zeigt „Paused“) | **Restore project** im Dashboard tippen (kostenlos), danach Keep-Alive-Workflow einmal manuell starten. |
| Android-App: „Keine Netzwerkverbindung“ / Fehler bei Anmeldung | APK wurde ohne Supabase-Variablen gebaut (Platzhalter). Variablen anlegen, **Android CI** erneut starten, neues APK installieren. |
| Android: Karte bleibt grau | `MAPS_API_KEY` fehlt oder ist nicht für Paket `de.ariendev.squadspot` + SHA-1 freigegeben. |
| Standort anderer Mitglieder erscheint nicht | Das Mitglied muss in der Android-/iOS-App „Live“ teilen, einen frischen Standort senden und im selben Squad sein. Die Web-App zeigt keine pausierten Mitglieder als Pin. |
| Karte/Liste aktualisiert sich verzögert | Realtime ist kostenlos begrenzt; die App lädt spätestens nach 60 Sekunden automatisch neu. |
| GitHub Pages zeigt 404 oder Web CI meldet „GitHub Pages not enabled“ | **Settings → Pages → Source: GitHub Actions** wählen und **Web CI** auf `main` erneut laufen lassen (der Build bleibt grün, bis Pages eingeschaltet ist). Die Adresse muss auf `/squadspot/` enden. |
| „Supabase Keep-Alive“ ist rot | `SUPABASE_URL`/`SUPABASE_ANON_KEY` fehlen oder sind falsch (HTTP 401). Variablen korrigieren und Workflow neu starten. |

## Testprotokoll

- [ ] Migration im SQL Editor: „Success. No rows returned“; Tabellen `profiles`, `squads`, `locations` vorhanden.
- [ ] Registrierung in der Web-App legt sofort eine Sitzung an und zeigt die Karte.
- [ ] Zweites Konto tritt per Code bei; beide sehen sich in der Mitgliederliste.
- [ ] Konto A lädt in der Android-App einen Standort hoch → Konto B sieht den Pin in App und Web; Konto A pausiert → Pin verschwindet.
- [ ] Squad verlassen (letztes Mitglied) → Squad verschwindet; Konto löschen (App) → Anmeldung schlägt danach fehl.
- [ ] Passwort-Reset-Mail öffnet die Web-App mit „Neues Passwort“.
- [ ] Fremdes Konto ohne gemeinsamen Squad sieht keine Profile, Squads oder Standorte (in der Web-Konsole oder per App-Test nicht sichtbar).
- [ ] Keep-Alive-Workflow: `HTTP 200`.
- [ ] GitHub Pages: Web-App unter `https://<dein-github-name>.github.io/squadspot/` erreichbar, nach Reload bleibt die Sitzung erhalten.
