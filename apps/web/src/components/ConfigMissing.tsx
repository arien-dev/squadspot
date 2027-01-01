import type { Lang } from '../lib/i18n';
import { usePreferences } from '../lib/preferences';
import { BrandMark } from './BrandMark';
import { PrefsTopBar } from './PreferencesControls';

const TEXT: Record<
  Lang,
  {
    eyebrow: string;
    title1: string;
    title2: string;
    lead: string;
    aria: string;
    dashboard: string;
    step1: string;
    step2a: string;
    step2b: string;
    step2c: string;
    devStep1: string;
    devStep2: string;
    prodStep1: string;
    prodStep2: string;
    note: string;
  }
> = {
  de: {
    eyebrow: 'WEB-APP · EINRICHTUNG',
    title1: 'Noch nicht mit',
    title2: 'Supabase verbunden.',
    lead: 'Die Web-App braucht zwei Werte aus deinem kostenlosen Supabase-Projekt. Keine Kreditkarte nötig.',
    aria: 'Einrichtung',
    dashboard: 'Supabase Dashboard',
    step1: 'Öffne das Supabase Dashboard und wähle dein Projekt (oder lege ein kostenloses Projekt an).',
    step2a: 'Gehe zu Project Settings → API Keys und kopiere den Publishable key (beginnt mit sb_publishable_…). Die Project URL steht unter Project Settings → Data API (in älteren Dashboards heißen beide Bereiche zusammen API).',
    step2b: 'Lege apps/web/.env.local an (Vorlage: .env.example) und trage beide Werte ein:',
    step2c: 'Starte die App neu (npm run dev) oder baue sie (npm run build).',
    devStep1: 'Lege apps/web/.env.local an (Vorlage: .env.example) und trage beide Werte ein:',
    devStep2: 'Starte die App neu (npm run dev) oder baue sie (npm run build).',
    prodStep1: 'Öffne in Cloudflare das Pages-Projekt und gehe zu Settings → Variables and Secrets (beim Anlegen „Environment variables“). Trage für Production ein:',
    prodStep2: 'Öffne Deployments und tippe beim neuesten Production-Deployment auf ⋯ → Retry deployment. Vite liest die Werte erst beim Build; Speichern allein reicht nicht.',
    note: 'Die vollständige Anleitung steht in docs/SUPABASE_SETUP.md.',
  },
  en: {
    eyebrow: 'WEB APP · SETUP',
    title1: 'Not connected',
    title2: 'to Supabase yet.',
    lead: 'The web app needs two values from your free Supabase project. No credit card required.',
    aria: 'Setup',
    dashboard: 'Supabase dashboard',
    step1: 'Open the Supabase dashboard and pick your project (or create a free project).',
    step2a: 'Go to Project Settings → API Keys and copy the Publishable key (starts with sb_publishable_…). The Project URL is under Project Settings → Data API (older dashboards call both areas API).',
    step2b: 'Create apps/web/.env.local (template: .env.example) and enter both values:',
    step2c: 'Restart the app (npm run dev) or build it (npm run build).',
    devStep1: 'Create apps/web/.env.local (template: .env.example) and enter both values:',
    devStep2: 'Restart the app (npm run dev) or build it (npm run build).',
    prodStep1: 'Open the Pages project in Cloudflare and go to Settings → Variables and Secrets (called “Environment variables” when creating it). Add for Production:',
    prodStep2: 'Open Deployments and tap ⋯ → Retry deployment on the newest production deployment. Vite reads the values only at build time; saving alone is not enough.',
    note: 'The full guide is in docs/SUPABASE_SETUP.md.',
  },
};

/** Setup screen shown when the Supabase build-time env vars are missing (local dev or Cloudflare Pages). */
export function ConfigMissing() {
  const { lang } = usePreferences();
  const text = TEXT[lang];
  const isDev = import.meta.env.DEV;

  return (
    <main className="config-page">
      <div className="config-inner">
        <div className="auth-topbar">
          <BrandMark />
          <PrefsTopBar />
        </div>
        <header className="config-header">
          <div className="eyebrow">{text.eyebrow}</div>
          <h1 className="display">
            {text.title1}
            <br />
            {text.title2}
          </h1>
          <p className="lead">{text.lead}</p>
        </header>

        <section className="glass config-card" aria-label={text.aria}>
          <ol className="config-steps">
            <li>
              {lang === 'de' ? (
                <>
                  Öffne das{' '}
                  <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">
                    {text.dashboard}
                  </a>{' '}
                  und wähle dein Projekt (oder lege ein kostenloses Projekt an).
                </>
              ) : (
                <>
                  Open the{' '}
                  <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">
                    {text.dashboard}
                  </a>{' '}
                  and pick your project (or create a free project).
                </>
              )}
            </li>
            <li>
              <strong>Project Settings → API Keys</strong> · <strong>Publishable key</strong> ·{' '}
              <strong>Project Settings → Data API</strong> · <strong>Project URL</strong>
              <span className="config-inline-note">{text.step2a}</span>
            </li>
            {isDev ? (
              <>
                <li>
                  {text.devStep1}
                  <pre className="code-block">{`VITE_SUPABASE_URL=https://dein-projekt.supabase.co\nVITE_SUPABASE_ANON_KEY=dein_publishable_key`}</pre>
                </li>
                <li>{text.devStep2}</li>
              </>
            ) : (
              <>
                <li>
                  {text.prodStep1}
                  <pre className="code-block">{`VITE_SUPABASE_URL=https://dein-projekt.supabase.co\nVITE_SUPABASE_ANON_KEY=dein_publishable_key\nNODE_VERSION=22`}</pre>
                </li>
                <li>{text.prodStep2}</li>
              </>
            )}
          </ol>
          <p className="config-note">
            {text.note.replace('docs/SUPABASE_SETUP.md', '')}
            <code>docs/SUPABASE_SETUP.md</code>
          </p>
        </section>
      </div>
    </main>
  );
}
