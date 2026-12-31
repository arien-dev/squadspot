import { BrandMark } from './BrandMark';

/** First-run screen when apps/web/.env.local has no Supabase credentials yet. */
export function ConfigMissing() {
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
            <li>
              Lege <code>apps/web/.env.local</code> an (Vorlage: <code>.env.example</code>) und
              trage beide Werte ein:
              <pre className="code-block">{`VITE_SUPABASE_URL=https://dein-projekt.supabase.co\nVITE_SUPABASE_ANON_KEY=dein_publishable_key`}</pre>
            </li>
            <li>
              Starte die App neu (<code>npm run dev</code>) oder baue sie (<code>npm run build</code>
              ).
            </li>
          </ol>
          <p className="config-note">
            Auf GitHub Pages kommen die Werte aus den Repository-Variablen{' '}
            <code>SUPABASE_URL</code> und <code>SUPABASE_ANON_KEY</code>. Die vollständige
            Anleitung steht in <code>docs/SUPABASE_SETUP.md</code>.
          </p>
        </section>
      </div>
    </main>
  );
}
