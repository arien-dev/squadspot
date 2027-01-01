import { AuthView } from './components/AuthView';
import { BrandMark } from './components/BrandMark';
import { ConfigMissing } from './components/ConfigMissing';
import { Dashboard } from './components/Dashboard';
import { Spinner } from './components/Feedback';
import { LegalView } from './components/LegalView';
import { ResetPasswordView } from './components/ResetPasswordView';
import { useAuthUser } from './hooks/useAuthUser';
import { usePasswordRecovery } from './hooks/usePasswordRecovery';
import { isSupabaseConfigured } from './lib/config';
import { usePreferences } from './lib/preferences';
import { legalPageForPath, usePath } from './lib/router';

export default function App() {
  const path = usePath();
  const legalPage = legalPageForPath(path);

  // Legal pages work without Supabase config or sign-in.
  if (legalPage) return <LegalView page={legalPage} />;
  if (!isSupabaseConfigured) return <ConfigMissing />;
  return <AuthGate />;
}

function AuthGate() {
  const user = useAuthUser();
  const recovery = usePasswordRecovery();
  const { t } = usePreferences();

  if (recovery.recovering) return <ResetPasswordView onDone={recovery.dismiss} />;

  if (user === undefined) {
    return (
      <main className="splash-page">
        <BrandMark />
        <Spinner />
        <span className="sr-only">{t('common.splashLoading')}</span>
      </main>
    );
  }
  if (!user) return <AuthView initialError={recovery.linkError} />;
  return <Dashboard key={user.id} uid={user.id} email={user.email ?? null} user={user} />;
}
