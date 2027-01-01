import { useI18n } from '../lib/i18n';
import { BrandMark } from './BrandMark';
import { TopControls } from './TopControls';

/** Setup screen shown when the Supabase build-time env vars are missing (local dev or Cloudflare Pages). */
export function ConfigMissing() {
  const isDev = import.meta.env.DEV;
  const { lang } = useI18n();
  const en = lang === 'en';

  return (
    <main className="config-page">
      <div className="config-inner">
        <div className="auth-top">
          <BrandMark />
          <TopControls />
        </div>
        <header className="config-header">
          <div className="eyebrow">{en ? 'WEB APP · SETUP' : 'WEB-APP · EINRICHTUNG'}</div>
          <h1 className="display">
            {en ? (
              <>
                Not connected to
                <br />
                Supabase yet.
              </>
            ) : (
              <>
                Noch nicht mit
                <br />
                Supabase verbunden.
              </>
            )}
          </h1>
          <p className="lead">
            {en
              ? 'The web app needs two values from your free Supabase project. No credit card required.'
              : 'Die Web-App braucht zwei Werte aus deinem kostenlosen Supabase-Projekt. Keine Kreditkarte nötig.'}
          </p>
        </header>

        <section className="glass config-card" aria-label={en ? 'Setup' : 'Einrichtung'}>
          <ol className="config-steps">
            <li>
              {en ? 'Open the ' : 'Öffne das '}
              <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">
                Supabase Dashboard
              </a>
              {en
                ? ' and choose your project (or create a free project).'
                : ' und wähle dein Projekt (oder lege ein kostenloses Projekt an).'}
            </li>
            <li>
              {en ? (
                <>
                  Go to <strong>Project Settings → API Keys</strong> and copy the{' '}
                  <strong>Publishable key</strong> (starts with <code>sb_publishable_…</code>). The{' '}
                  <strong>Project URL</strong> is under <strong>Project Settings → Data API</strong>{' '}
                  (older dashboards call both areas <strong>API</strong>).
                </>
              ) : (
                <>
                  Gehe zu <strong>Project Settings → API Keys</strong> und kopiere den{' '}
                  <strong>Publishable key</strong> (beginnt mit <code>sb_publishable_…</code>). Die{' '}
                  <strong>Project URL</strong> steht unter <strong>Project Settings → Data API</strong>{' '}
                  (in älteren Dashboards heißen beide Bereiche zusammen <strong>API</strong>).
                </>
              )}
            </li>
            {isDev ? (
              <>
                <li>
                  {en ? (
                    <>
                      Create <code>apps/web/.env.local</code> (template: <code>.env.example</code>)
                      and enter both values:
                    </>
                  ) : (
                    <>
                      Lege <code>apps/web/.env.local</code> an (Vorlage: <code>.env.example</code>)
                      und trage beide Werte ein:
                    </>
                  )}
                  <pre className="code-block">{`VITE_SUPABASE_URL=https://dein-projekt.supabase.co\nVITE_SUPABASE_ANON_KEY=dein_publishable_key`}</pre>
                </li>
                <li>
                  {en ? (
                    <>
                      Restart the app (<code>npm run dev</code>) or build it (
                      <code>npm run build</code>).
                    </>
                  ) : (
                    <>
                      Starte die App neu (<code>npm run dev</code>) oder baue sie (
                      <code>npm run build</code>).
                    </>
                  )}
                </li>
              </>
            ) : (
              <>
                <li>
                  {en ? (
                    <>
                      Open the Pages project in Cloudflare and go to{' '}
                      <strong>Settings → Variables and Secrets</strong>. Add for Production:
                    </>
                  ) : (
                    <>
                      Öffne in Cloudflare das Pages-Projekt und gehe zu{' '}
                      <strong>Settings → Variables and Secrets</strong> (beim Anlegen „Environment
                      variables“). Trage für Production ein:
                    </>
                  )}
                  <pre className="code-block">{`VITE_SUPABASE_URL=https://dein-projekt.supabase.co\nVITE_SUPABASE_ANON_KEY=dein_publishable_key\nNODE_VERSION=22`}</pre>
                </li>
                <li>
                  {en ? (
                    <>
                      Open <strong>Deployments</strong> and tap{' '}
                      <strong>⋯ → Retry deployment</strong> on the newest production deployment. Vite
                      reads the values at build time; saving alone is not enough.
                    </>
                  ) : (
                    <>
                      Öffne <strong>Deployments</strong> und tippe beim neuesten
                      Production-Deployment auf <strong>⋯ → Retry deployment</strong>. Vite liest
                      die Werte erst beim Build; Speichern allein reicht nicht.
                    </>
                  )}
                </li>
              </>
            )}
          </ol>
          <p className="config-note">
            {en ? 'The full guide is in ' : 'Die vollständige Anleitung steht in '}
            <code>docs/SUPABASE_SETUP.md</code>.
          </p>
        </section>
      </div>
    </main>
  );
}
