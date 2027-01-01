import { useI18n } from '../lib/i18n';
import type { Route } from '../lib/router';
import { BrandMark } from './BrandMark';
import { LanguageSwitch, LegalFooter, ThemeToggle } from './HeaderControls';

function LegalHeader({ onNavigate }: { onNavigate: (to: Route) => void }) {
  const { t } = useI18n();
  return (
    <header className="legal-top">
      <button type="button" className="brand-button" onClick={() => onNavigate('/')}>
        <BrandMark compact />
      </button>
      <div className="top-bar-actions">
        <LanguageSwitch />
        <ThemeToggle />
      </div>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('/')}>
        {t('backToApp')}
      </button>
    </header>
  );
}

export function LegalPage({
  kind,
  onNavigate,
}: {
  kind: 'impressum' | 'datenschutz';
  onNavigate: (to: Route) => void;
}) {
  const { lang, t } = useI18n();
  const isDe = lang === 'de';

  return (
    <main className="legal-page">
      <div className="legal-inner">
        <LegalHeader onNavigate={onNavigate} />

        {kind === 'impressum' ? (
          <article className="legal-content">
            <div className="eyebrow">{isDe ? 'RECHTLICHES' : 'LEGAL'}</div>
            <h1 className="display">{t('footerImpressum')}</h1>
            <section className="glass legal-card">
              {isDe ? (
                <>
                  <h2>Angaben gemäß § 5 DDG</h2>
                  <p>
                    SquadSpot ist ein privates, nicht-kommerzielles Projekt. Es enthält keine
                    Werbung und keine kostenpflichtigen Angebote.
                  </p>
                  <p>
                    Verantwortlich für den Betrieb dieser Anwendung:
                    <br />
                    <strong>arien-dev</strong>
                    <br />
                    Kontakt:{' '}
                    <a href="https://github.com/arien-dev" target="_blank" rel="noreferrer">
                      github.com/arien-dev
                    </a>
                  </p>
                  <h2>Haftung für Inhalte</h2>
                  <p>
                    Die Inhalte dieser Anwendung werden mit größter Sorgfalt erstellt. Für die
                    Richtigkeit, Vollständigkeit und Aktualität wird jedoch keine Gewähr
                    übernommen. Standortdaten stammen von den Nutzern selbst und können ungenau
                    oder veraltet sein.
                  </p>
                  <h2>Haftung für Links</h2>
                  <p>
                    Die Karte verwendet Kartenkacheln von OpenStreetMap. Für Inhalte externer
                    Seiten sind ausschließlich die jeweiligen Betreiber verantwortlich.
                  </p>
                  <h2>Urheberrecht</h2>
                  <p>
                    Der Quellcode ist auf{' '}
                    <a href="https://github.com/arien-dev/squadspot" target="_blank" rel="noreferrer">
                      GitHub
                    </a>{' '}
                    unter der dort angegebenen Lizenz veröffentlicht.
                  </p>
                </>
              ) : (
                <>
                  <h2>Information according to § 5 DDG (German law)</h2>
                  <p>
                    SquadSpot is a private, non-commercial project. It contains no advertising and
                    no paid offers.
                  </p>
                  <p>
                    Responsible for this application:
                    <br />
                    <strong>arien-dev</strong>
                    <br />
                    Contact:{' '}
                    <a href="https://github.com/arien-dev" target="_blank" rel="noreferrer">
                      github.com/arien-dev
                    </a>
                  </p>
                  <h2>Liability for content</h2>
                  <p>
                    The content of this application is created with great care. However, no
                    guarantee is given for accuracy, completeness or timeliness. Location data
                    comes from the users themselves and may be inaccurate or outdated.
                  </p>
                  <h2>Liability for links</h2>
                  <p>
                    The map uses map tiles from OpenStreetMap. The respective operators are solely
                    responsible for external content.
                  </p>
                  <h2>Copyright</h2>
                  <p>
                    The source code is published on{' '}
                    <a href="https://github.com/arien-dev/squadspot" target="_blank" rel="noreferrer">
                      GitHub
                    </a>{' '}
                    under the license stated there.
                  </p>
                </>
              )}
            </section>
          </article>
        ) : (
          <article className="legal-content">
            <div className="eyebrow">{isDe ? 'RECHTLICHES' : 'LEGAL'}</div>
            <h1 className="display">{t('footerPrivacy')}</h1>
            <section className="glass legal-card">
              {isDe ? (
                <>
                  <h2>Verantwortliche Stelle</h2>
                  <p>
                    SquadSpot wird als privates Projekt von <strong>arien-dev</strong> betrieben.
                    Kontakt:{' '}
                    <a href="https://github.com/arien-dev" target="_blank" rel="noreferrer">
                      github.com/arien-dev
                    </a>
                    .
                  </p>
                  <h2>Welche Daten wir verarbeiten</h2>
                  <ul>
                    <li>
                      <strong>Konto:</strong> E-Mail-Adresse, Anzeigename, Initialen sowie die
                      Kennung deines Supabase-Kontos. Bei der Anmeldung mit Google erhalten wir
                      deine E-Mail-Adresse und deinen Namen von Google.
                    </li>
                    <li>
                      <strong>Standort:</strong> Latitude, Längengrad, Genauigkeit, Akkustand und
                      Teilungseinstellungen – nur solange du teilst. Bei grober Präzision rundet der
                      Server die Koordinaten auf zwei Nachkommastellen.
                    </li>
                    <li>
                      <strong>Einmalige Browser-Freigabe:</strong> Teilst du deinen Standort im
                      Browser, speichern wir ihn für eine Stunde mit der Kennzeichnung
                      „Browser“. Danach wird er ausgeblendet und automatisch gelöscht.
                    </li>
                    <li>
                      <strong>Squads:</strong> Squad-Name, Invite-Code, Mitgliederliste und
                      Owner-Rolle.
                    </li>
                  </ul>
                  <h2>Wohin die Daten gehen</h2>
                  <p>
                    Datenbank und Anmeldung laufen bei Supabase (Region Frankfurt, EU), die
                    Web-App wird über Cloudflare Pages ausgeliefert. Die Karte lädt Kartenkacheln
                    von OpenStreetMap; dabei wird deine IP-Adresse an openstreetmap.org
                    übertragen. Es gibt keine Werbung, kein Tracking und keinen Verkauf von Daten.
                  </p>
                  <h2>Wer deinen Standort sieht</h2>
                  <p>
                    Nur Mitglieder deiner Squads, und nur solange du teilst. Pausieren entfernt
                    deinen Standort sofort. Ohne Update verschwindet er nach 24 Stunden
                    (Browser-Freigabe nach einer Stunde). Andere Mitglieder sehen niemals deine
                    E-Mail-Adresse.
                  </p>
                  <h2>Speicherdauer und Löschung</h2>
                  <p>
                    Standorte werden automatisch nach Ablauf gelöscht. In den Einstellungen der
                    Web-App kannst du deinen Anzeigenamen ändern und dein Konto löschen. Dabei
                    werden Profil, Standort und Mitgliedschaften dauerhaft entfernt; bei Squads
                    mit weiteren Mitgliedern geht die Owner-Rolle über.
                  </p>
                  <h2>Cookies und lokale Speicherung</h2>
                  <p>
                    Wir setzen keine Werbe- oder Analyse-Cookies ein. Im Browser speichern wir
                    nur deine Anmelde-Sitzung, deine Sprachwahl und deine Design-Wahl (hell/dunkel).
                  </p>
                  <h2>Deine Rechte</h2>
                  <p>
                    Du hast das Recht auf Auskunft, Berichtigung, Löschung und Datenübertragbarkeit
                    sowie ein Widerspruchsrecht. Melde dich dafür über die oben genannte
                    Kontaktmöglichkeit.
                  </p>
                </>
              ) : (
                <>
                  <h2>Responsible party</h2>
                  <p>
                    SquadSpot is run as a private project by <strong>arien-dev</strong>. Contact:{' '}
                    <a href="https://github.com/arien-dev" target="_blank" rel="noreferrer">
                      github.com/arien-dev
                    </a>
                    .
                  </p>
                  <h2>What data we process</h2>
                  <ul>
                    <li>
                      <strong>Account:</strong> email address, display name, initials and your
                      Supabase account id. When you sign in with Google, we receive your email
                      address and name from Google.
                    </li>
                    <li>
                      <strong>Location:</strong> latitude, longitude, accuracy, battery level and
                      sharing settings – only while you share. With coarse precision the server
                      rounds coordinates to two decimal places.
                    </li>
                    <li>
                      <strong>One-time browser share:</strong> when you share your location in the
                      browser, we store it for one hour marked as “browser”. Afterwards it is
                      hidden and deleted automatically.
                    </li>
                    <li>
                      <strong>Squads:</strong> squad name, invite code, member list and owner role.
                    </li>
                  </ul>
                  <h2>Where the data goes</h2>
                  <p>
                    Database and authentication run at Supabase (Frankfurt region, EU); the web
                    app is delivered via Cloudflare Pages. The map loads tiles from OpenStreetMap,
                    which receives your IP address. There is no advertising, no tracking and no
                    selling of data.
                  </p>
                  <h2>Who can see your location</h2>
                  <p>
                    Only members of your squads, and only while you share. Pausing removes your
                    location immediately. Without an update it disappears after 24 hours (browser
                    share after one hour). Other members never see your email address.
                  </p>
                  <h2>Retention and deletion</h2>
                  <p>
                    Locations are deleted automatically after expiry. In the web app settings you
                    can change your display name and delete your account. This permanently removes
                    your profile, location and memberships; in squads with other members the owner
                    role passes on.
                  </p>
                  <h2>Cookies and local storage</h2>
                  <p>
                    We use no advertising or analytics cookies. The browser stores only your
                    sign-in session, your language choice and your theme choice (light/dark).
                  </p>
                  <h2>Your rights</h2>
                  <p>
                    You have the right to access, rectification, deletion and data portability, as
                    well as the right to object. Use the contact option above for this.
                  </p>
                </>
              )}
            </section>
          </article>
        )}

        <LegalFooter onNavigate={onNavigate} />
      </div>
    </main>
  );
}
