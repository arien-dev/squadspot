import type { Lang } from '../lib/i18n';
import { usePreferences } from '../lib/preferences';
import { navigate, type LegalPage } from '../lib/router';
import { BrandMark } from './BrandMark';
import { PrefsTopBar } from './PreferencesControls';

interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

interface LegalContent {
  title: string;
  intro: string;
  sections: LegalSection[];
  note: string;
}

const IMPRINT: Record<Lang, LegalContent> = {
  de: {
    title: 'Impressum',
    intro: 'Angaben zum Anbieter von SquadSpot.',
    sections: [
      {
        heading: 'Anbieter',
        paragraphs: ['SquadSpot wird betrieben von arien-dev.'],
      },
      {
        heading: 'Kontakt',
        paragraphs: [
          'Du erreichst uns über GitHub: github.com/arien-dev. Für Anfragen zu Konto, Datenschutz oder Inhalten antworte bitte über dieses Profil.',
        ],
      },
      {
        heading: 'Inhalte und Dienste Dritter',
        paragraphs: [
          'Die Karte nutzt Kacheln von OpenStreetMap (OpenStreetMap-Mitwirkende, ODbL). Anmeldung und Datenhaltung laufen über Supabase, das Hosting über Cloudflare Pages.',
        ],
      },
      {
        heading: 'Haftung für Links',
        paragraphs: [
          'Für Inhalte externer Links sind die jeweiligen Betreiber verantwortlich. Zum Zeitpunkt der Verlinkung waren keine Rechtsverstöße erkennbar.',
        ],
      },
    ],
    note: 'Hinweis: Dieses Impressum ist eine Vorlage. Ergänze vor einer öffentlichen Veröffentlichung deinen vollständigen Namen und deine Postanschrift, wie es § 5 DDG verlangt.',
  },
  en: {
    title: 'Imprint',
    intro: 'Provider information for SquadSpot.',
    sections: [
      {
        heading: 'Provider',
        paragraphs: ['SquadSpot is run by arien-dev.'],
      },
      {
        heading: 'Contact',
        paragraphs: [
          'You can reach us on GitHub: github.com/arien-dev. For questions about your account, privacy or content, please reply through this profile.',
        ],
      },
      {
        heading: 'Content and third-party services',
        paragraphs: [
          'The map uses tiles from OpenStreetMap (OpenStreetMap contributors, ODbL). Sign-in and data storage run on Supabase, hosting on Cloudflare Pages.',
        ],
      },
      {
        heading: 'Liability for links',
        paragraphs: [
          'The operators of external links are responsible for their content. At the time of linking, no legal violations were recognisable.',
        ],
      },
    ],
    note: 'Note: This imprint is a template. Before publishing it publicly, add your full name and postal address as required by § 5 DDG (German law).',
  },
};

const PRIVACY: Record<Lang, LegalContent> = {
  de: {
    title: 'Datenschutzerklärung',
    intro:
      'Diese Erklärung beschreibt, welche Daten SquadSpot verarbeitet, wofür und wie du die Verarbeitung beendest.',
    sections: [
      {
        heading: 'Verantwortlich',
        paragraphs: ['Verantwortlich für SquadSpot ist arien-dev (Kontakt über github.com/arien-dev).'],
      },
      {
        heading: 'Konto und Anmeldung',
        paragraphs: [
          'Du meldest dich mit E-Mail und Passwort oder mit Google an. Der Passwort-Hash wird bei Supabase Auth gespeichert, nie im Klartext. Bei der Google-Anmeldung übermittelt Google deine E-Mail-Adresse, deinen Namen und eine Profil-Kennung an Supabase; es gelten zusätzlich die Datenschutzregeln von Google.',
        ],
      },
      {
        heading: 'Profil und Squads',
        paragraphs: [
          'Gespeichert werden Anzeigename, Initialen, E-Mail-Adresse, Einstellungen zum Teilen sowie deine Squad-Mitgliedschaften. Squad-Mitglieder sehen über die Karte nur Anzeigename, Initialen, Teilen-Status und Standort – niemals deine E-Mail-Adresse oder andere Squads.',
        ],
      },
      {
        heading: 'Standort',
        bullets: [
          'App: Dein Standort wird laufend aktualisiert, solange du teilst, und nach 24 Stunden ohne Update ausgeblendet. Pausieren blendet ihn sofort aus.',
          'Browser: Du kannst deinen Standort einmalig teilen. Er wird nur für 1 Stunde und nur für deine Squad-Mitglieder angezeigt und danach nicht weiter aktualisiert. Der Browser fragt dabei nach deiner Erlaubnis.',
          'Sichtbar ist der Standort nur für Mitglieder gemeinsamer Squads. Es gibt kein Tracking außerhalb deiner Squads.',
        ],
      },
      {
        heading: 'Hosting und Browser-Speicher',
        paragraphs: [
          'Die Daten liegen bei Supabase (Postgres, Auth, Realtime; Projekt in der EU, Region Frankfurt). Die Web-App wird über Cloudflare Pages ausgeliefert. Kartenkacheln lädt OpenStreetMap, dabei wird deine IP-Adresse an deren Server übertragen. Im Browser speichern wir nur deine Sitzung sowie Sprache und Design (localStorage). Es gibt keine Werbung und kein Tracking.',
        ],
      },
      {
        heading: 'Speicherdauer und Löschung',
        paragraphs: [
          'Du kannst dein Konto jederzeit in den Einstellungen löschen. Dabei werden Profil, Standort, Mitgliedschaften und der Anmelde-Account sofort entfernt. Bist du das letzte Mitglied eines Squads, wird der Squad gelöscht; sonst geht die Owner-Rolle an ein anderes Mitglied über.',
        ],
      },
      {
        heading: 'Deine Rechte',
        paragraphs: [
          'Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch sowie auf Beschwerde bei einer Datenschutz-Aufsichtsbehörde. Anzeigename und Konto kannst du direkt in den Einstellungen ändern bzw. löschen.',
        ],
      },
    ],
    note: 'Hinweis: Diese Datenschutzerklärung ist eine technische Vorlage und keine Rechtsberatung. Lass sie vor einer öffentlichen Veröffentlichung rechtlich prüfen.',
  },
  en: {
    title: 'Privacy policy',
    intro:
      'This policy describes which data SquadSpot processes, why, and how you can stop the processing.',
    sections: [
      {
        heading: 'Controller',
        paragraphs: ['SquadSpot is operated by arien-dev (contact via github.com/arien-dev).'],
      },
      {
        heading: 'Account and sign-in',
        paragraphs: [
          'You sign in with email and password or with Google. The password hash is stored in Supabase Auth, never in plain text. With Google sign-in, Google sends your email address, your name and a profile id to Supabase; Google’s own privacy rules also apply.',
        ],
      },
      {
        heading: 'Profile and squads',
        paragraphs: [
          'We store display name, initials, email address, sharing settings and your squad memberships. Squad members only see display name, initials, sharing status and location on the map – never your email address or other squads.',
        ],
      },
      {
        heading: 'Location',
        bullets: [
          'App: Your location updates continuously while you share and is hidden after 24 hours without an update. Pausing hides it right away.',
          'Browser: You can share your location once. It is shown for only 1 hour and only to your squad members, and is not updated afterwards. The browser asks for your permission first.',
          'The location is visible only to members of shared squads. There is no tracking outside your squads.',
        ],
      },
      {
        heading: 'Hosting and browser storage',
        paragraphs: [
          'Data is stored at Supabase (Postgres, Auth, Realtime; EU project, Frankfurt region). The web app is delivered through Cloudflare Pages. Map tiles come from OpenStreetMap, which receives your IP address. In the browser we store only your session plus language and theme (localStorage). There are no ads and no tracking.',
        ],
      },
      {
        heading: 'Retention and deletion',
        paragraphs: [
          'You can delete your account at any time in the settings. This removes your profile, location, memberships and sign-in account right away. If you are the last member of a squad, the squad is deleted; otherwise the owner role moves to another member.',
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          'You have the right to access, rectification, deletion, restriction of processing, data portability and objection, and to complain to a data protection authority. You can change your display name or delete your account directly in the settings.',
        ],
      },
    ],
    note: 'Note: This privacy policy is a technical template and not legal advice. Have it reviewed before publishing it publicly.',
  },
};

export function LegalView({ page }: { page: LegalPage }) {
  const { lang, t } = usePreferences();
  const content = page === 'imprint' ? IMPRINT[lang] : PRIVACY[lang];

  return (
    <main className="legal-page">
      <div className="legal-inner">
        <div className="auth-topbar">
          <BrandMark />
          <PrefsTopBar />
        </div>
        <button type="button" className="btn btn-secondary btn-sm legal-back" onClick={() => navigate('/')}>
          ← {t('legal.backToApp')}
        </button>
        <header className="legal-header">
          <h1 className="display">{content.title}</h1>
          <p className="lead">{content.intro}</p>
        </header>
        <article className="glass legal-card">
          {content.sections.map((section) => (
            <section key={section.heading} className="legal-section">
              <h2>{section.heading}</h2>
              {section.paragraphs?.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {section.bullets && (
                <ul>
                  {section.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          <p className="legal-note">{content.note}</p>
        </article>
        <nav className="legal-links" aria-label="Legal">
          <button type="button" className="text-btn" onClick={() => navigate('/datenschutz')}>
            {t('legal.privacy')}
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" className="text-btn" onClick={() => navigate('/impressum')}>
            {t('legal.imprint')}
          </button>
        </nav>
      </div>
    </main>
  );
}
