import { AuthView } from './components/AuthView';
import { BrandMark } from './components/BrandMark';
import { ConfigMissing } from './components/ConfigMissing';
import { Dashboard } from './components/Dashboard';
import { Spinner } from './components/Feedback';
import { LegalPage } from './components/LegalPage';
import { ResetPasswordView } from './components/ResetPasswordView';
import { useAuthUser } from './hooks/useAuthUser';
import { usePasswordRecovery } from './hooks/usePasswordRecovery';
import { isSupabaseConfigured } from './lib/config';
import { useI18n } from './lib/i18n';
import { useRouter } from './lib/router';

export default function App() {
  const { path } = useRouter();

  if (path === '/impressum') return <LegalPage kind="imprint" />;
  if (path === '/datenschutz') return <LegalPage kind="privacy" />;
  if (!isSupabaseConfigured) return <ConfigMissing />;
  return <AuthGate />;
}

function AuthGate() {
  const user = useAuthUser();
  const recovery = usePasswordRecovery();
  const { t } = useI18n();

  if (recovery.recovering) return <ResetPasswordView onDone={recovery.dismiss} />;

  if (user === undefined) {
    return (
      <main className="splash-page">
        <BrandMark />
        <Spinner />
        <span className="sr-only">{t('auth.loading')}</span>
      </main>
    );
  }
  if (!user) return <AuthView initialError={recovery.linkError} />;
  return <Dashboard key={user.id} uid={user.id} email={user.email ?? null} />;
}
