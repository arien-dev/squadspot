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
import { LanguageProvider, useI18n } from './lib/i18n';
import { useRoute } from './lib/router';
import { ThemeProvider } from './lib/theme';

export default function App() {
  return (
    <LanguageProvider>
      <ThemeProvider>
        <Router />
      </ThemeProvider>
    </LanguageProvider>
  );
}

function Router() {
  const { route, navigate } = useRoute();

  if (route === '/impressum') return <LegalPage kind="impressum" onNavigate={navigate} />;
  if (route === '/datenschutz') return <LegalPage kind="datenschutz" onNavigate={navigate} />;
  if (!isSupabaseConfigured) return <ConfigMissing onNavigate={navigate} />;
  return <AuthGate onNavigate={navigate} />;
}

function AuthGate({ onNavigate }: { onNavigate: ReturnType<typeof useRoute>['navigate'] }) {
  const user = useAuthUser();
  const recovery = usePasswordRecovery();
  const { t } = useI18n();

  if (recovery.recovering) return <ResetPasswordView onDone={recovery.dismiss} />;

  if (user === undefined) {
    return (
      <main className="splash-page">
        <BrandMark />
        <Spinner />
        <span className="sr-only">{t('loadingAuth')}</span>
      </main>
    );
  }
  if (!user) return <AuthView initialError={recovery.linkError} onNavigate={onNavigate} />;
  return <Dashboard key={user.id} uid={user.id} user={user} onNavigate={onNavigate} />;
}
