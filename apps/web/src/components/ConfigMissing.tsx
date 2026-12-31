import { DEFAULT_PROJECT_ID } from '../lib/config';
import { BrandMark } from './BrandMark';

/** First-run screen when apps/web/.env.local has no web app credentials yet. */
export function ConfigMissing() {
  const consoleUrl = `https://console.firebase.google.com/project/${DEFAULT_PROJECT_ID}/settings/general`;
  return (
    <main className="config-page">
      <div className="config-inner">
        <BrandMark />
        <header className="config-header">
          <div className="eyebrow">WEB-APP · EINRICHTUNG</div>
          <h1 className="display">
            Noch nicht mit
            <br />
            Firebase verbunden.
          </h1>
          <p className="lead">
            Die Web-App ist für das Projekt <strong>{DEFAULT_PROJECT_ID}</strong> vorbereitet. Es
            fehlen nur zwei Werte aus der Firebase Console.
          </p>
        </header>

        <section className="glass config-card" aria-label="Einrichtung">
          <ol className="config-steps">
            <li>
              Öffne die{' '}
              <a href={consoleUrl} target="_blank" rel="noreferrer">
                Firebase Console → Projekteinstellungen → Allgemein
              </a>{' '}
              und lege unter <strong>Deine Apps → App hinzufügen → Web</strong> die App
              „SquadSpot Web“ an, falls sie noch nicht existiert.
            </li>
            <li>
              Kopiere aus der Web-App-Konfiguration die Werte <code>apiKey</code> und{' '}
              <code>appId</code>.
            </li>
            <li>
              Lege <code>apps/web/.env.local</code> an (Vorlage: <code>.env.example</code>) und
              trage die Werte ein:
              <pre className="code-block">{`VITE_FIREBASE_API_KEY=…\nVITE_FIREBASE_APP_ID=…`}</pre>
              <span className="config-inline-note">
                Projekt-ID <code>{DEFAULT_PROJECT_ID}</code>, Auth-Domain und die übrigen Werte
                sind bereits voreingestellt.
              </span>
            </li>
            <li>
              Starte die App neu (<code>npm run dev</code>) oder baue sie (<code>npm run build</code>
              ).
            </li>
          </ol>
          <p className="config-note">
            Voraussetzungen im Firebase-Projekt: Unter <strong>Authentication</strong> ist{' '}
            <strong>E-Mail/Passwort</strong> aktiviert und die Firestore-Regeln aus{' '}
            <code>shared/firestore</code> sind deployt. Die vollständige Anleitung steht in{' '}
            <code>docs/FIREBASE_SETUP.md</code>.
          </p>
        </section>
      </div>
    </main>
  );
}
