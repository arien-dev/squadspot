import { useI18n } from '../lib/i18n';
import { useRouter } from '../lib/router';
import { BrandMark } from './BrandMark';
import { FooterLinks, TopControls } from './TopControls';

type LegalKind = 'imprint' | 'privacy';

function ImprintContent({ lang }: { lang: 'de' | 'en' }) {
  if (lang === 'en') {
    return (
      <>
        <h1 className="display">Imprint</h1>
        <p className="lead">Information about the provider of SquadSpot.</p>
        <section className="glass legal-card">
          <h2>Provider</h2>
          <p>Arien-dev</p>
          <p>SquadSpot is a private, non-commercial project.</p>
          <h2>Contact</h2>
          <p>
            GitHub:{' '}
            <a href="https://github.com/arien-dev" target="_blank" rel="noreferrer">
              github.com/arien-dev
            </a>
          </p>
          <h2>Responsible for the content</h2>
          <p>Arien-dev (address on request via GitHub).</p>
          <h2>Liability for links</h2>
          <p>
            SquadSpot contains links to external websites (for example GitHub, OpenStreetMap and
            Supabase). We are not responsible for their content.
          </p>
          <h2>Map data</h2>
          <p>
            Map tiles come from OpenStreetMap contributors and are used under the Open Database
            License (ODbL).
          </p>
        </section>
      </>
    );
  }
  return (
    <>
      <h1 className="display">Impressum</h1>
      <p className="lead">Angaben zum Anbieter von SquadSpot.</p>
      <section className="glass legal-card">
        <h2>Anbieter</h2>
        <p>Arien-dev</p>
        <p>SquadSpot ist ein privates, nicht kommerzielles Projekt.</p>
        <h2>Kontakt</h2>
        <p>
          GitHub:{' '}
          <a href="https://github.com/arien-dev" target="_blank" rel="noreferrer">
            github.com/arien-dev
          </a>
        </p>
        <h2>Verantwortlich für den Inhalt</h2>
        <p>Arien-dev (Anschrift auf Anfrage über GitHub).</p>
        <h2>Haftung für Links</h2>
        <p>
          SquadSpot enthält Links zu externen Websites (z. B. GitHub, OpenStreetMap und Supabase).
          Für deren Inhalte sind wir nicht verantwortlich.
        </p>
        <h2>Kartendaten</h2>
        <p>
          Kartenkacheln stammen von OpenStreetMap-Mitwirkenden und werden unter der Open Database
          License (ODbL) verwendet.
        </p>
      </section>
    </>
  );
}

function PrivacyContent({ lang }: { lang: 'de' | 'en' }) {
  if (lang === 'en') {
    return (
      <>
        <h1 className="display">Privacy</h1>
        <p className="lead">How SquadSpot handles your data.</p>
        <section className="glass legal-card">
          <h2>Controller</h2>
          <p>
            Arien-dev. Contact via{' '}
            <a href="https://github.com/arien-dev" target="_blank" rel="noreferrer">
              github.com/arien-dev
            </a>
            .
          </p>
          <h2>What data is processed</h2>
          <ul>
            <li>Account data: e-mail address, display name, initials.</li>
            <li>
              Sign-in with Google: Google transmits your e-mail address and name to Supabase Auth.
              We do not receive a password.
            </li>
            <li>
              Location: latitude, longitude, accuracy, optionally speed, heading and battery level.
              Only while you activate sharing.
            </li>
            <li>Squad memberships and invite codes.</li>
          </ul>
          <h2>Purpose and legal basis</h2>
          <p>
            The data is used only to show your location to members of your squads (Art. 6(1)(b)
            GDPR). Without your consent to location access, no location is collected.
          </p>
          <h2>One-time browser share</h2>
          <p>
            If you use “Share location once”, the browser sends a single location fix to Supabase.
            It is marked as shared once in the browser and is not updated automatically.
          </p>
          <h2>Storage and deletion</h2>
          <p>
            Locations expire after 24 hours and are hidden automatically. Pausing sharing removes
            your location immediately. You can delete your account in the settings; profile,
            location and squad memberships are deleted permanently. In squads with other members
            the owner role transfers.
          </p>
          <h2>Recipients and processors</h2>
          <ul>
            <li>Supabase (database, authentication, realtime) as processor.</li>
            <li>Cloudflare Pages for hosting the web app.</li>
            <li>Google for sign-in if you choose Google.</li>
            <li>OpenStreetMap tile servers for the map (your IP address is transmitted).</li>
          </ul>
          <h2>No tracking</h2>
          <p>
            There is no advertising, no tracking and no sale of location data. The only local
            storage entries are the selected language and theme.
          </p>
          <h2>Your rights</h2>
          <p>
            You have the right to access, rectification, erasure, restriction, data portability and
            objection. Contact us via GitHub. You may also complain to a data protection authority.
          </p>
        </section>
      </>
    );
  }
  return (
    <>
      <h1 className="display">Datenschutz</h1>
      <p className="lead">So geht SquadSpot mit deinen Daten um.</p>
      <section className="glass legal-card">
        <h2>Verantwortlich</h2>
        <p>
          Arien-dev. Kontakt über{' '}
          <a href="https://github.com/arien-dev" target="_blank" rel="noreferrer">
            github.com/arien-dev
          </a>
          .
        </p>
        <h2>Welche Daten verarbeitet werden</h2>
        <ul>
          <li>Kontodaten: E-Mail-Adresse, Anzeigename, Initialen.</li>
          <li>
            Anmeldung mit Google: Google übermittelt E-Mail-Adresse und Namen an Supabase Auth. Wir
            erhalten kein Passwort.
          </li>
          <li>
            Standort: Breiten- und Längengrad, Genauigkeit, optional Geschwindigkeit, Richtung und
            Akkustand. Nur solange du das Teilen aktivierst.
          </li>
          <li>Squad-Mitgliedschaften und Invite-Codes.</li>
        </ul>
        <h2>Zweck und Rechtsgrundlage</h2>
        <p>
          Die Daten werden nur verwendet, um deinen Standort Mitgliedern deiner Squads anzuzeigen
          (Art. 6 Abs. 1 lit. b DSGVO). Ohne deine Erlaubnis für den Standortzugriff wird kein
          Standort erfasst.
        </p>
        <h2>Einmaliges Teilen im Browser</h2>
        <p>
          Nutzt du „Standort einmalig teilen“, sendet der Browser einen einzelnen Standort an
          Supabase. Er wird als einmalig im Browser geteilt markiert und nicht automatisch
          aktualisiert.
        </p>
        <h2>Speicherung und Löschung</h2>
        <p>
          Standorte verfallen nach 24 Stunden und werden automatisch ausgeblendet. Pausieren
          entfernt deinen Standort sofort. In den Einstellungen kannst du dein Konto löschen;
          Profil, Standort und Squad-Mitgliedschaften werden dauerhaft gelöscht. Bei Squads mit
          weiteren Mitgliedern geht die Owner-Rolle über.
        </p>
        <h2>Empfänger und Auftragsverarbeiter</h2>
        <ul>
          <li>Supabase (Datenbank, Anmeldung, Echtzeit) als Auftragsverarbeiter.</li>
          <li>Cloudflare Pages für das Hosting der Web-App.</li>
          <li>Google für die Anmeldung, wenn du Google wählst.</li>
          <li>
            OpenStreetMap-Kachelserver für die Karte (deine IP-Adresse wird dabei übertragen).
          </li>
        </ul>
        <h2>Kein Tracking</h2>
        <p>
          Es gibt keine Werbung, kein Tracking und keinen Verkauf von Standortdaten. Lokal werden
          nur die gewählte Sprache und das Design gespeichert.
        </p>
        <h2>Deine Rechte</h2>
        <p>
          Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung,
          Datenübertragbarkeit und Widerspruch. Kontakt über GitHub. Außerdem kannst du dich bei
          einer Datenschutzbehörde beschweren.
        </p>
      </section>
    </>
  );
}

export function LegalPage({ kind }: { kind: LegalKind }) {
  const { lang, t } = useI18n();
  const { navigate } = useRouter();

  return (
    <main className="legal-page">
      <div className="legal-inner">
        <div className="auth-top">
          <BrandMark />
          <TopControls />
        </div>
        <button type="button" className="text-btn legal-back" onClick={() => navigate('/')}>
          ← {t('nav.backHome')}
        </button>
        {kind === 'imprint' ? <ImprintContent lang={lang} /> : <PrivacyContent lang={lang} />}
        <FooterLinks onNavigate={navigate} />
      </div>
    </main>
  );
}
