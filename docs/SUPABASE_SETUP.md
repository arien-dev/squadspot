# SquadSpot – Supabase und Cloudflare Pages einrichten (kostenlos, nur iPad/iPhone)

Diese Anleitung richtet das komplette Backend (Supabase) und die Web-App (Cloudflare Pages) ein. Du brauchst **keinen PC, kein Terminal und keine Kreditkarte**. Alles läuft in Safari auf dem iPad oder iPhone. Das iPad ist bequemer: Tippe auf **aA → Websiteversion anfordern**, dann ist die Oberfläche übersichtlicher.

So ist SquadSpot aufgeteilt:

- **Supabase Free:** Datenbank (Postgres), Anmeldung (E-Mail/Passwort) und Echtzeit-Verbindungen (Realtime). Kein Firebase, kein eigener Server.
- **Cloudflare Pages (Free):** baut und liefert die Web-App aus `apps/web` unter `https://<projektname>.pages.dev` (oder deiner eigenen Domain) aus.
- **GitHub:** Quellcode, Builds für Android (APK) und iOS (Kompilierprüfung) über GitHub Actions sowie der tägliche Keep-Alive-Ping für Supabase.

Es gibt keine Kreditkarte, kein „Pay as you go“ und keine automatische Abrechnung. Wird ein Gratis-Kontingent überschritten, begrenzen Supabase bzw. Cloudflare den Dienst, statt Geld zu verlangen.

## Was du vorher brauchst

- Ein Supabase-Konto (Anmeldung per E-Mail oder GitHub).
- Ein kostenloses Cloudflare-Konto (Anmeldung per E-Mail oder GitHub; keine Kreditkarte nötig) für Cloudflare Pages.
- Zugriff auf das GitHub-Repository `arien-dev/squadspot` (oder deinen Fork) im Browser.
- Für Passwort-Reset an Freunde: ein kostenloses SMTP-Konto (z. B. Brevo oder Resend, ohne Kreditkarte). Supabase' eingebauter Test-Mailversand liefert nur an Team-Adressen deines eigenen Projekts, siehe Schritt 3.
- Etwa 20–30 Minuten Zeit.

## Was die kostenlosen Tarife bieten (und was du wissen musst)

### Supabase Free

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

### Cloudflare Pages Free

| Punkt | Free-Tarif |
|---|---|
| Kosten | 0 €, keine Kreditkarte, kein Zahlungsmittel |
| Bandbreite und Anfragen | unbegrenzt für statische Dateien |
| Builds | 500 pro Monat |
| HTTPS | inklusive, auch für `*.pages.dev` |
| Umgebungsvariablen | werden beim Build in die Web-App eingebettet |

Auch hier gilt: Die genauen Zahlen können sich ändern; prüfe sie bei Bedarf auf `developers.cloudflare.com/pages/platform/limits`. Ein Push auf `main` löst einen Build aus; für SquadSpot reichen die Gratis-Kontingente weit aus.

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

Die gesamte Logik steckt in einer einzigen SQL-Datei: Tabellen, Trigger, Row-Level-Security-Regeln, RPC-Funktionen, die Realtime-Publikation und der öffentliche Storage-Bucket `avatars` für Profilbilder (max. 2 MB, JPEG/PNG/WebP) mit seinen Zugriffsregeln.

1. Öffne auf dem iPad/iPhone die Datei auf GitHub:
   `https://github.com/arien-dev/squadspot/blob/main/shared/supabase/migrations/0001_init.sql`
2. Tippe oben rechts auf **Raw** (bzw. das Rohdatei-Symbol), sodass nur der SQL-Text zu sehen ist.
3. Alles markieren und kopieren: lange auf den Text tippen → **Alles auswählen** → **Kopieren**.
4. Im Supabase-Dashboard links auf **SQL Editor** tippen → **New query**.
5. Den kopierten Text in das Editorfeld einfügen (lange tippen → **Einsetzen**). Der Text ist lang; das ist normal.
6. **Run** tippen (grüner Knopf, ggf. „Run“-Symbol). Warte einige Sekunden.

Erwartetes Ergebnis: **„Success. No rows returned“**.

Kontrolle: Links unter **Table Editor** sollten jetzt die Tabellen `profiles`, `squads` und `locations` erscheinen; unter **Storage** der öffentliche Bucket `avatars`.

> Die Migration ist wiederholbar. Du kannst sie jederzeit erneut ausführen, ohne Daten zu verlieren. Wenn beim ersten Lauf etwas fehlschlägt (z. B. weil du nur einen Teil eingefügt hast), kopiere die Datei erneut vollständig und führe sie noch einmal aus. Bei einem bestehenden Projekt ergänzt ein erneuter Lauf unter anderem `profiles.avatar_path`, den Storage-Bucket `avatars` mit Zugriffsregeln sowie die RPC `publish_web_location`.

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

### Optional: „Mit Google fortfahren“ einrichten

Die Web-App hat auf der Anmelde- und Registrierungsseite einen Knopf **„Mit Google fortfahren“**. Damit er funktioniert, brauchst du einmalig einen Google-OAuth-Client (kostenlos):

1. Öffne `https://console.cloud.google.com` und lege ein Projekt an (oder wähle ein vorhandenes).
2. Unter **APIs & Services → OAuth consent screen** den Bildschirm ausfüllen (Nutzertyp „Extern“, App-Name `SquadSpot`, Support-E-Mail; als Testnutzer deine eigene Adresse eintragen).
3. Unter **APIs & Services → Credentials → Create Credentials → OAuth client ID** den Typ **Web application** wählen.
4. Bei **Authorized redirect URIs** diese Adresse eintragen (genau deinen Projekt-Code aus dem Supabase-Dashboard einsetzen):
   `https://<projektcode>.supabase.co/auth/v1/callback`
   (Den Projektcode siehst du in der Supabase-Adresse `https://supabase.com/dashboard/project/<projektcode>`.)
5. Client-ID und Client-Secret kopieren.
6. Im Supabase-Dashboard **Authentication → Sign In / Providers → Google** einschalten, Client-ID und Secret eintragen, speichern.
7. Die **Redirect URL** der Web-App ist schon über **Schritt 5c** (`https://<projektname>.pages.dev/**`) erlaubt. Google-Konten ohne Passwort können sich danach ohne Passwort anmelden; ihr Anzeigename kommt aus dem Google-Namen, ist aber in den Einstellungen änderbar.

> Die **URL Configuration** (Site URL und Redirect URLs) trägst du in **Schritt 5c** ein, sobald deine Cloudflare-Adresse feststeht.

### E-Mail-Versand für Passwort-Reset (SMTP)

Supabase' eingebauter Test-Mailversand verschickt E-Mails **nur an Adressen von Mitgliedern deines Supabase-Projekts** (also an dich selbst). An Freunde oder andere Nutzer wird der Versand mit „Email address not authorized“ abgelehnt. Damit „Passwort vergessen?“ für alle funktioniert, brauchst du einen eigenen SMTP-Versand – auch das geht kostenlos und nur im Browser:

1. Lege bei einem Anbieter mit kostenlosem Kontingent ein Konto an, z. B. **Brevo** oder **Resend** (beide ohne Kreditkarte nutzbar; prüfe die aktuellen Gratis-Limits).
2. Bestätige dort deine Absenderadresse.
3. Im Supabase-Dashboard **Authentication → SMTP Settings** öffnen und Host, Port, Benutzername, Passwort und Absenderadresse eintragen. Speichern.
4. Test: In der Web-App „Passwort vergessen?“ mit der Adresse eines Freundes auslösen.

Ohne eigenen SMTP funktionieren Registrierung und Anmeldung normal; nur Passwort-Reset-Mails an andere Adressen kommen nicht an. Den Link zum Zurücksetzen des eigenen Team-Kontos kannst du trotzdem testen.

---

## Schritt 4: API-Werte holen

1. Im Dashboard unten links auf das **Zahnrad → Project Settings**.
2. Notiere dir zwei Werte:
   - **Project URL** – steht unter **Data API** (in älteren Dashboards unter **API**), sieht aus wie `https://abcdefghijklmnop.supabase.co`
   - **Publishable key** – steht unter **API Keys**, beginnt mit `sb_publishable_...`. In älteren Dashboards heißt er **anon public** (Reiter „Legacy anon, service_role API keys“) und beginnt mit `eyJ...`.
3. Den **Publishable key** trägst du überall als `SUPABASE_ANON_KEY` bzw. `VITE_SUPABASE_ANON_KEY` ein. Der Name der Variablen bleibt aus Kompatibilitätsgründen gleich. Falls eine ältere App-Version damit Probleme meldet, funktioniert vorübergehend der Legacy-`anon public`-Key (`eyJ...`); Supabase kündigt die Legacy-Schlüssel Anfang 2027 an.
4. Diese zwei Werte sind **öffentlich**. Sie dürfen in der Web-App und in der App stecken; die Sicherheitsregeln (RLS) schützen die Daten.

> **Niemals** den **service_role**-Key oder einen **`sb_secret_...`**-Key in eine App, eine Webseite, eine Cloudflare- oder GitHub-Variable oder eine Nachricht kopieren. Der umgeht alle Sicherheitsregeln. SquadSpot braucht ihn nirgends.

---

## Schritt 5: GitHub und Cloudflare Pages konfigurieren

### 5a. GitHub-Repository-Variablen anlegen

Diese Variablen gelten für die Android- und iOS-Builds, die CI und den Keep-Alive-Ping. Die Web-App auf Cloudflare Pages braucht dieselben Supabase-Werte zusätzlich in Cloudflare (Schritt 5b).

1. Öffne das Repository auf GitHub im Browser: `https://github.com/arien-dev/squadspot`.
2. Tippe auf **Settings → Secrets and variables → Actions**.
3. Wechsle auf den Reiter **Variables** (nicht „Secrets“).
4. **New repository variable**:
   - Name: `SUPABASE_URL` – Value: deine Project URL
   - Name: `SUPABASE_ANON_KEY` – Value: dein Publishable key (oder Legacy `anon public` key)
   - Optional (nur für Android-Karte): Name `MAPS_API_KEY` – Value: dein Google-Maps-API-Key (siehe unten)
5. Speichern.

Die Workflows lesen diese Variablen automatisch aus. Deshalb musst du keine Geheimnisse ins Repository schreiben.

### 5b. Web-App auf Cloudflare Pages veröffentlichen

1. Öffne in Safari `https://dash.cloudflare.com` und melde dich an – oder erstelle ein kostenloses Cloudflare-Konto (keine Kreditkarte nötig).
2. In der Seitenleiste **Workers & Pages** öffnen (je nach Dashboard-Version unter **Compute (Workers)**) → **Create** → Reiter **Pages** → **Connect to Git** (bzw. „Import an existing Git repository“).
3. Verbinde GitHub und wähle das Repository `squadspot` (oder deinen Fork) → **Begin setup**.
4. **Project name:** ein eindeutiger Name, z. B. `squadspot-max`. Der Name ist weltweit auf `pages.dev` vergeben; wenn er belegt ist, hänge etwas an (z. B. `squadspot-max-2026`). Deine Adresse wird `https://<projektname>.pages.dev`.
5. **Production branch:** `main`.
6. **Framework preset:** `Vite`. Prüfe bzw. setze unter **Build settings** (ggf. **Advanced**):
   - **Root directory:** `apps/web`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`

   Die Abhängigkeiten aus `package-lock.json` installiert Cloudflare vor dem Build automatisch.
7. **Environment variables** (im Abschnitt „Environment variables“; später unter **Settings → Variables and Secrets**): für Production eintragen:
   - `VITE_SUPABASE_URL` = Project URL aus Schritt 4
   - `VITE_SUPABASE_ANON_KEY` = Publishable key aus Schritt 4
   - `NODE_VERSION` = `22` (wichtig: Vite 7 braucht Node 22; ohne diesen Wert kann der Build mit einer zu alten Node-Version fehlschlagen)
8. **Save and Deploy** tippen. Der erste Build dauert 1–3 Minuten. Im Build-Log steht am Ende ein grüner Haken; oben steht deine Adresse `https://<projektname>.pages.dev`.
9. Öffne die Adresse in Safari. Du solltest die Anmeldeseite mit „Wo ist dein Squad?“ sehen.

Wichtig:

- Jeder Push auf `main` baut und veröffentlicht die Web-App automatisch neu. Cloudflare Pages ist dein Hosting; GitHub Pages wird nicht verwendet.
- Vite bettet `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` beim Build in die App ein. Wenn du die Variablen in Cloudflare änderst oder nachträgst, reicht Speichern nicht: Öffne **Deployments**, tippe beim neuesten Production-Deployment auf das Menü (⋯) → **Retry deployment** (oder pushe einen neuen Commit auf `main`).
- Fehlt eine der beiden Supabase-Variablen, baut Cloudflare trotzdem; die Seite zeigt dann „Noch nicht mit Supabase verbunden“.
- Die GitHub-Variablen aus 5a liest Cloudflare nicht. Die Supabase-Werte müssen in Cloudflare ebenfalls eingetragen sein.

### 5c. Cloudflare-Adresse in Supabase eintragen

1. Im Supabase-Dashboard links auf **Authentication → URL Configuration**.
2. **Site URL:** `https://<projektname>.pages.dev/` (genau deinen Namen aus 5b einsetzen; die Adresse muss auf `/` enden).
3. **Redirect URLs:** nacheinander hinzufügen:
   - `https://<projektname>.pages.dev/**`
   - `squadspot://login-callback` (Rückkehr der Google-Anmeldung in der iOS-App)
   - `http://localhost:3000/**` (nur nötig, wenn du die Web-App später lokal startest)
4. Speichern.

Wozu das gut ist: Der Link in der „Passwort vergessen“-E-Mail öffnet die Web-App auf Cloudflare. Dort erscheint dann das Formular **„Neues Passwort“**. Die Android- und iOS-App nutzen dieselbe Seite zum Zurücksetzen. Wenn du später eine eigene Domain an Cloudflare hängst, trage sie hier zusätzlich ein und setze die Site URL auf die neue Adresse.

### 5d. Keep-Alive-Ping starten

1. Im GitHub-Repository **Actions → Supabase Keep-Alive → Run workflow**.
2. Der Lauf sollte grün sein und `Supabase response: HTTP 200` zeigen. Damit pingt GitHub die Datenbank ab jetzt täglich.

---

## Schritt 6: Testen

1. Öffne die Web-App (`https://<projektname>.pages.dev/`).
2. Tippe auf **Registrieren**, gib Anzeigename, E-Mail und ein Passwort mit mindestens 8 Zeichen ein → **Konto erstellen**. Du landest direkt auf der Karte.
3. Erstelle einen Squad (z. B. „Freitagsrunde“). Der 6-stellige Code wird angezeigt; mit „Kopieren“ in die Zwischenablage.
4. Öffne die Web-App in einem privaten Tab (oder einem anderen Browser) und registriere ein zweites Konto. Tippe auf **Beitreten**, gib den Code ein → beide Konten sehen sich in der Mitgliederliste.
5. Melde dich ab und wieder an; teste „Passwort vergessen?“:
   - E-Mail eingeben → „Passwort vergessen?“ → Postfach prüfen. Wichtig: Der eingebaute Test-Mailversand liefert nur an Team-Adressen deines Supabase-Projekts; für andere Adressen zuerst SMTP einrichten (Schritt 3).
   - Link antippen → die Web-App öffnet sich mit **„Neues Passwort“** → neues Passwort speichern → du bist angemeldet.
   - Kommt keine Mail: SMTP-Einstellungen prüfen, Spam-Ordner ansehen oder ein paar Minuten warten (Rate-Limit).

### Optional: Android-App bauen und installieren

1. **Google Maps (optional):** Die Karte in der Android-App braucht einen Google-Maps-API-Key. In der Google Cloud Console ein Projekt anlegen, „Maps SDK for Android“ aktivieren, API-Key erstellen und auf Paket `de.ariendev.squadspot` + SHA-1 beschränken. Ohne Key startet die App, die Karte bleibt aber leer.
2. Lege den Key als GitHub-Variable `MAPS_API_KEY` an (wie in 5a).
3. **Actions → Android CI → Run workflow** (Branch `main`). Nach einigen Minuten ist der Lauf grün; unter **Artifacts** liegt `squadspot-android-debug` als ZIP mit der APK.
4. Am einfachsten lädst du das Artifact direkt auf dem Android-Handy herunter (GitHub im Browser öffnen → Actions → Lauf → Artifact antippen → ZIP entpacken → APK antippen → Installation aus dieser Quelle erlauben). Alternativ auf dem iPad herunterladen, in der Dateien-App entpacken und auf das Android-Gerät übertragen.
5. In der App registrieren oder anmelden (dasselbe Konto wie im Web funktioniert), Squad erstellen/beitreten, Standort teilen erlauben. Der Standort erscheint in der Web-App und auf anderen Geräten.

### iOS-App und IPA

Die iOS-App wird in der CI ohne Signierung gebaut. Der Workflow **iOS IPA** (`ios-ipa.yml`) baut zusätzlich ein **unsigniertes IPA** und legt es unter **Actions → Lauf → Artifacts** als `squadspot-ios-ipa-unsigned` ab. Zum Installieren auf einem echten iPhone muss das IPA neu signiert werden – zum Beispiel mit Xcode, AltStore oder Sideloadly und einer Apple-ID (kostenlose Entwickler-Signierung für 7 Tage). Die Google-Anmeldung in der App kehrt über `squadspot://login-callback` zurück; diese Adresse muss unter **Authentication → URL Configuration → Redirect URLs** stehen und der Google-Provider aktiviert sein. Die Anleitung zum lokalen Build steht im README. In `apps/ios/SquadSpot/Core/Config/SupabaseConfig.swift` trägst du Project URL und Publishable key (oder Legacy anon key) ein (die CI erledigt das automatisch aus den Repository-Variablen).

---

## Wie es weitergeht

- **GitHub Pages aufräumen (falls früher aktiv):** In den GitHub-Repository-Einstellungen unter **Settings → Pages** die Quelle entfernen bzw. Pages deaktivieren. In Supabase unter **Authentication → URL Configuration** alte `github.io`-Einträge löschen, damit Reset-Links nur noch auf die Cloudflare-Adresse zeigen.
- **Eigene Domain (optional):** Im Cloudflare-Pages-Projekt unter **Custom domains** eine Domain hinzufügen. Danach in Supabase unter **URL Configuration** die Site URL und Redirect URLs auf die neue Adresse umstellen. Ein neuer Build ist dafür nicht nötig, weil die App absolute Pfade ab `/` nutzt.
- **Neues Projekt, gleiche Schritte:** Du kannst die SQL-Datei jederzeit in einem weiteren Supabase-Projekt ausführen, die Variablen in GitHub und Cloudflare anpassen und ein neues Cloudflare-Pages-Projekt mit demselben Repository verbinden.
- **Lokal entwickeln (mit PC/Mac):**
  - Web: `apps/web/.env.local` mit `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY`, dann `npm ci && npm run dev`.
  - Android: `SUPABASE_URL` und `SUPABASE_ANON_KEY` als Gradle-Property oder Umgebungsvariable.
  - iOS: Werte in `SupabaseConfig.swift` eintragen.
  - SQL-Tests: `cd shared/supabase/tests && npm ci && npm test`.
- **Sicherheit:** Die Row-Level-Security-Regeln sind in der Migration fest verdrahtet. Ändere sie nicht in der Supabase-Oberfläche, ohne die Regeln im Repository anzupassen. Der Publishable/anon key ist öffentlich; der service_role-Key bzw. `sb_secret_...`-Key bleibt geheim.
- **Grenzen:** Remote-Push (FCM/APNs) ist absichtlich nicht enthalten. Android zeigt lokale Hinweise, solange der Standort-Service läuft; iOS zeigt lokale Hinweise nur bei geöffneter App. Widgets funktionieren ohne Push. Laufendes Live-Teilen geht nur in den nativen Apps; im Browser lässt sich der Standort einmalig teilen (1 Stunde sichtbar).

## Fehlerbehebung

| Problem | Ursache / Lösung |
|---|---|
| Web zeigt „Noch nicht mit Supabase verbunden“ | `VITE_SUPABASE_URL` und/oder `VITE_SUPABASE_ANON_KEY` fehlen im Cloudflare-Pages-Projekt (**Settings → Variables and Secrets**) oder wurden nach dem letzten Build geändert. Variablen prüfen, dann **Deployments → ⋯ → Retry deployment**. Die GitHub-Variablen gelten nur für CI und Apps, nicht für Cloudflare. |
| Cloudflare-Build schlägt fehl (z. B. „Unsupported engine“ oder „vite: not found“) | Unter **Settings → Builds & deployments** prüfen: Root directory `apps/web`, Build command `npm run build`, Build output directory `dist`. Zusätzlich `NODE_VERSION=22` setzen (Vite 7 braucht Node 22). Das Build-Log zeigt die genaue Ursache. |
| Cloudflare-Seite zeigt 404 oder bleibt leer | Build output directory muss `dist` sein (bei Root directory `apps/web`). Nach der Korrektur **Retry deployment** tippen. |
| Passwort-Reset-Link öffnet eine falsche oder nicht erreichbare Seite | In Supabase unter **Authentication → URL Configuration** Site URL und Redirect URLs auf `https://<projektname>.pages.dev/` bzw. `https://<projektname>.pages.dev/**` setzen (Schritt 5c). Nach einer eigenen Domain ebenfalls anpassen. |
| Nach Registrierung: „Konto erstellt. Bestätige die E-Mail-Adresse …“ | **Confirm email** ist noch an. Authentication → Sign In / Providers → Email → Confirm email ausschalten → speichern. Die E-Mail kann trotzdem bestätigt werden; danach Anmeldung möglich. |
| „Diese E-Mail-Adresse wird bereits verwendet.“ | Konto existiert schon. Anmelden oder anderes Konto verwenden. |
| „Keine Berechtigung …“ oder Datenbankfehler | Migration wurde nicht (vollständig) ausgeführt. SQL-Datei komplett kopieren und erneut im SQL Editor ausführen. |
| Passwort-Reset-Mail kommt nicht an („Email address not authorized“) | Der eingebaute Test-Mailversand liefert nur an Team-Adressen des Supabase-Projekts. Unter **Authentication → SMTP Settings** eigenen SMTP-Versand (z. B. Brevo/Resend) eintragen; sonst Rate-Limit/Spam prüfen. |
| „Mit Google fortfahren“ meldet „provider is not enabled“ oder „redirect_uri_mismatch“ | Google-Provider in Supabase (Authentication → Sign In / Providers → Google) fehlt oder die Redirect URI in der Google Console lautet nicht `https://<projektcode>.supabase.co/auth/v1/callback`. Beides laut Schritt 3 eintragen. |
| Google-Anmeldung in der iOS-App kehrt nicht zurück | `squadspot://login-callback` in Supabase unter **Authentication → URL Configuration → Redirect URLs** ergänzen und die App neu bauen. |
| Nach dem Update fehlt im Browser die Funktion „Standort einmalig teilen“ bzw. „Einmalig im Browser geteilt von …“ | Die SQL-Migration wurde noch nicht erneut ausgeführt. `shared/supabase/migrations/0001_init.sql` komplett im SQL Editor ausführen (sie ergänzt die Spalte `source` und die RPC `publish_web_location`). |
| Profilbild lässt sich nicht hochladen („Bucket not found“ oder „not allowed“) | Die Migration wurde noch nicht erneut ausgeführt oder der Storage-Bucket fehlt. `shared/supabase/migrations/0001_init.sql` komplett im SQL Editor ausführen; unter **Storage** muss danach der öffentliche Bucket `avatars` (max. 2 MB, JPEG/PNG/WebP) erscheinen. Erlaubt sind nur Bilder im eigenen Ordner `<uid>/`; die Web-App verkleinert sie vorher auf 256 px JPEG. |
| Safari auf iPad/iPhone zeigt beim Teilen keinen Standortdialog | Seite direkt in Safari öffnen (nicht in einer eingebetteten Vorschau und nicht über das Home-Screen-Symbol). In iOS/iPadOS unter **Einstellungen → Apps → Safari → Standort** „Beim Verwenden der App“ wählen (ältere Versionen: **Einstellungen → Datenschutz & Sicherheit → Ortungsdienste → Safari-Websites**), in Safari im Seitenmenü (⋯) **Website-Einstellungen → Standort → Erlauben**, danach erneut „Standort einmalig teilen“ tippen. Die Seite muss per HTTPS geladen sein. |
| `npm run build` in Cloudflare scheitert an Typen | `NODE_VERSION=22` und Root `apps/web` prüfen; neuere Web-Änderungen brauchen Node 22. |
| Web lädt, aber Anmeldung sagt „Der Link ist ungültig oder abgelaufen“ | Der Reset-Link wurde schon benutzt oder ist abgelaufen. Neuen Link anfordern. |
| Projekt pausiert (Dashboard zeigt „Paused“) | **Restore project** im Dashboard tippen (kostenlos), danach Keep-Alive-Workflow einmal manuell starten. |
| Android-App: „Keine Netzwerkverbindung“ / Fehler bei Anmeldung | APK wurde ohne Supabase-Variablen gebaut (Platzhalter). Variablen anlegen, **Android CI** erneut starten, neues APK installieren. |
| Android: Karte bleibt grau | `MAPS_API_KEY` fehlt oder ist nicht für Paket `de.ariendev.squadspot` + SHA-1 freigegeben. |
| Standort anderer Mitglieder erscheint nicht | Das Mitglied muss in der Android-/iOS-App „Live“ teilen, einen frischen Standort senden und im selben Squad sein. Die Web-App zeigt keine pausierten Mitglieder als Pin. |
| Karte/Liste aktualisiert sich verzögert | Realtime ist kostenlos begrenzt; die App lädt spätestens nach 60 Sekunden automatisch neu. |
| „Supabase Keep-Alive“ ist rot | `SUPABASE_URL`/`SUPABASE_ANON_KEY` fehlen in den GitHub-Variablen oder sind falsch (HTTP 401). Variablen korrigieren und Workflow neu starten. |

## Testprotokoll

- [ ] Migration im SQL Editor: „Success. No rows returned“; Tabellen `profiles`, `squads`, `locations` und Storage-Bucket `avatars` (öffentlich) vorhanden.
- [ ] Cloudflare Pages: erster Build grün, Web-App unter `https://<projektname>.pages.dev/` per HTTPS erreichbar, nach Reload bleibt die Sitzung erhalten.
- [ ] Cloudflare Pages: Variable testweise ändern → „Retry deployment“ → neue Werte sind in der Web-App aktiv.
- [ ] Registrierung in der Web-App legt sofort eine Sitzung an und zeigt die Karte.
- [ ] Zweites Konto tritt per Code bei; beide sehen sich in der Mitgliederliste.
- [ ] Konto A lädt in der Android-App einen Standort hoch → Konto B sieht den Pin in App und Web; Konto A pausiert → Pin verschwindet.
- [ ] Web: „Mit Google fortfahren“ funktioniert; Sprachumschalter DE/EN und Design-Umschalter Hell/Dunkel/System wirken und bleiben nach Reload erhalten; `/impressum` und `/datenschutz` laden auch direkt; Einstellungen: Anzeigename ändern, Profilbild hochladen (erscheint in Kopfzeile, Mitgliederliste und Karten-Pin), Profilbild entfernen (Initialen erscheinen wieder) und Konto löschen; „Standort einmalig teilen“ teilt einmalig im Browser (Hinweis „Einmalig im Browser geteilt von …“).
- [ ] Safari auf iPad/iPhone (HTTPS): Tippen auf „Standort einmalig teilen“ öffnet den Systemdialog „Standort teilen?“; Ablehnen zeigt die Fehlermeldung mit iOS-/iPadOS-Anleitung. In einer eingebetteten Vorschau erscheint der Hinweis mit „In neuem Tab öffnen“ statt eines stummen Fehlschlags.
- [ ] Squad verlassen (letztes Mitglied) → Squad verschwindet; Konto löschen (App) → Anmeldung schlägt danach fehl.
- [ ] Passwort-Reset-Mail öffnet die Web-App mit „Neues Passwort“ (eigenes SMTP bzw. Team-Adresse vorausgesetzt).
- [ ] Fremdes Konto ohne gemeinsamen Squad sieht keine Profile, Squads oder Standorte (in der Web-Konsole oder per App-Test nicht sichtbar).
- [ ] Zwei Konten in einem gemeinsamen Squad: Ein Konto kann per Konsole weder E-Mail noch `active_squad_ids` des anderen lesen und dessen andere Squads nicht ohne Code beitreten (direkter `profiles`-Select liefert nur die eigene Zeile; `get_squad_members` liefert keine E-Mail und keine Squad-IDs).
- [ ] Keep-Alive-Workflow: `HTTP 200`.
