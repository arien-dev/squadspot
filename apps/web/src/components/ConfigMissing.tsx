import { useI18n } from '../lib/i18n';
import type { Route } from '../lib/router';
import { BrandMark } from './BrandMark';
import { LanguageSwitch, LegalFooter, ThemeToggle } from './HeaderControls';

/** Setup screen shown when the Supabase build-time env vars are missing (local dev or Cloudflare Pages). */
export function ConfigMissing({ onNavigate }: { onNavigate: (to: Route) => void }) {
  const isDev = import.meta.env.DEV;
  const { lang, t } = useI18n();
  const isDe = lang === 'de';

  return (
    <main className="config-page">
      <div className="config-inner">
        <div className="auth-top">
          <BrandMark />
          <div className="top-bar-actions">
            <LanguageSwitch />
            <ThemeToggle />
          </div>
        </div>
        <header className="config-header">
          <div className="eyebrow">{t('configEyebrow')}</div>
          <h1 className="display">
            {t('configTitle1')}
            <br />
            {t('configTitle2')}
          </h1>
          <p className="lead">{t('configLead')}</p>
        </header>

        <section className="glass config-card" aria-label={isDe ? 'Einrichtung' : 'Setup'}>
          <ol className="config-steps">
            <li>
              {isDe ? 'Öffne das ' : 'Open the '}
              <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">
                Supabase Dashboard
              </a>
              {isDe
                ? ' und wähle dein Projekt (oder lege ein kostenloses Projekt an).'
                : ' and pick your project (or create a free project).'}
            </li>
            <li>
              {isDe ? (
                <>
                  Gehe zu <strong>Project Settings → API Keys</strong> und kopiere den{' '}
                  <strong>Publishable key</strong> (beginnt mit{' '}
                  <code>sb_publishable_…</code>). Die <strong>Project URL</strong> steht unter{' '}
                  <strong>Project Settings → Data API</strong> (in älteren Dashboards heißen beide
                  Bereiche zusammen <strong>API</strong>).
                </>
              ) : (
                <>
                  Go to <strong>Project Settings → API Keys</strong> and copy the{' '}
                  <strong>Publishable key</strong> (starts with <code>sb_publishable_…</code>).
                  The <strong>Project URL</strong> is under <strong>Project Settings → Data API</strong>{' '}
                  (older dashboards call both areas <strong>API</strong>).
                </>
              )}
            </li>
            {isDev ? (
              <>
                <li>
                  {isDe ? (
                    <>
                      Lege <code>apps/web/.env.local</code> an (Vorlage: <code>.env.example</code>)
                      und trage beide Werte ein:
                    </>
                  ) : (
                    <>
                      Create <code>apps/web/.env.local</code> (template:{' '}
                      <code>.env.example</code>) and add both values:
                    </>
                  )}
                  <pre className="code-block">{`VITE_SUPABASE_URL=https://dein-projekt.supabase.co\nVITE_SUPABASE_ANON_KEY=dein_publishable_key`}</pre>
                </li>
                <li>
                  {isDe ? (
                    <>
                      Starte die App neu (<code>npm run dev</code>) oder baue sie (
                      <code>npm run build</code>).
                    </>
                  ) : (
                    <>
                      Restart the app (<code>npm run dev</code>) or build it (
                      <code>npm run build</code>).
                    </>
                  )}
                </li>
              </>
            ) : (
              <>
                <li>
                  {isDe ? (
                    <>
                      Öffne in Cloudflare das Pages-Projekt und gehe zu{' '}
                      <strong>Settings → Variables and Secrets</strong>. Trage für Production ein:
                    </>
                  ) : (
                    <>
                      In Cloudflare, open the Pages project and go to{' '}
                      <strong>Settings → Variables and Secrets</strong>. Add for Production:
                    </>
                  )}
                  <pre className="code-block">{`VITE_SUPABASE_URL=https://dein-projekt.supabase.co\nVITE_SUPABASE_ANON_KEY=dein_publishable_key\nNODE_VERSION=22`}</pre>
                </li>
                <li>
                  {isDe ? (
                    <>
                      Öffne <strong>Deployments</strong> und tippe beim neuesten
                      Production-Deployment auf <strong>⋯ → Retry deployment</strong>. Vite liest
                      die Werte erst beim Build; Speichern allein reicht nicht.
                    </>
                  ) : (
                    <>
                      Open <strong>Deployments</strong> and choose{' '}
                      <strong>⋯ → Retry deployment</strong> on the newest production deployment.
                      Vite reads the values at build time; saving alone is not enough.
                    </>
                  )}
                </li>
              </>
            )}
          </ol>
          <p className="config-note">{t('configNote')}</p>
        </section>
        <LegalFooter onNavigate={onNavigate} />
      </div>
    </main>
  );
}
