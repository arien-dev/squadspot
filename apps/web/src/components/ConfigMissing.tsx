import { BrandMark } from './BrandMark';

/** Setup screen shown when the Supabase build-time env vars are missing (local dev or Cloudflare Pages). */
export function ConfigMissing() {
  const isDev = import.meta.env.DEV;

  return (
    <main className="config-page">
      <div className="config-inner">
        <BrandMark />
        <header className="config-header">
          <div className="eyebrow">WEB-APP · EINRICHTUNG</div>
          <h1 className="display">
            Noch nicht mit
            <br />
            Supabase verbunden.
          </h1>
          <p className="lead">
            Die Web-App braucht zwei Werte aus deinem kostenlosen Supabase-Projekt. Keine
            Kreditkarte nötig.
          </p>
        </header>

        <section className="glass config-card" aria-label="Einrichtung">
          <ol className="config-steps">
            <li>
              Öffne das{' '}
              <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">
                Supabase Dashboard
              </a>{' '}
              und wähle dein Projekt (oder lege ein kostenloses Projekt an).
            </li>
            <li>
              Gehe zu <strong>Project Settings → API Keys</strong> und kopiere den{' '}
              <strong>Publishable key</strong> (beginnt mit <code>sb_publishable_…</code>). Die{' '}
              <strong>Project URL</strong> steht unter <strong>Project Settings → Data API</strong>{' '}
              (in älteren Dashboards heißen beide Bereiche zusammen <strong>API</strong>).
            </li>
            {isDev ? (
              <>
                <li>
                  Lege <code>apps/web/.env.local</code> an (Vorlage: <code>.env.example</code>) und
                  trage beide Werte ein:
                  <pre className="code-block">{`VITE_SUPABASE_URL=https://dein-projekt.supabase.co\nVITE_SUPABASE_ANON_KEY=dein_publishable_key`}</pre>
                </li>
                <li>
                  Starte die App neu (<code>npm run dev</code>) oder baue sie (<code>npm run build</code>
                  ).
                </li>
              </>
            ) : (
              <>
                <li>
                  Öffne in Cloudflare das Pages-Projekt und gehe zu{' '}
                  <strong>Settings → Variables and Secrets</strong> (beim Anlegen „Environment
                  variables“). Trage für Production ein:
                  <pre className="code-block">{`VITE_SUPABASE_URL=https://dein-projekt.supabase.co\nVITE_SUPABASE_ANON_KEY=dein_publishable_key\nNODE_VERSION=22`}</pre>
                </li>
                <li>
                  Öffne <strong>Deployments</strong> und tippe beim neuesten Production-Deployment
                  auf <strong>⋯ → Retry deployment</strong>. Vite liest die Werte erst beim Build;
                  Speichern allein reicht nicht.
                </li>
              </>
            )}
          </ol>
          <p className="config-note">
            Die vollständige Anleitung steht in <code>docs/SUPABASE_SETUP.md</code>.
          </p>
        </section>
      </div>
    </main>
  );
}
