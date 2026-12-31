import { AuthView } from './components/AuthView';
import { BrandMark } from './components/BrandMark';
import { ConfigMissing } from './components/ConfigMissing';
import { Dashboard } from './components/Dashboard';
import { Spinner } from './components/Feedback';
import { ResetPasswordView } from './components/ResetPasswordView';
import { useAuthUser } from './hooks/useAuthUser';
import { usePasswordRecovery } from './hooks/usePasswordRecovery';
import { isSupabaseConfigured } from './lib/config';

export default function App() {
  if (!isSupabaseConfigured) return <ConfigMissing />;
  return <AuthGate />;
}

function AuthGate() {
  const user = useAuthUser();
  const recovery = usePasswordRecovery();

  if (recovery.recovering) return <ResetPasswordView onDone={recovery.dismiss} />;

  if (user === undefined) {
    return (
      <main className="splash-page">
        <BrandMark />
        <Spinner />
        <span className="sr-only">Anmeldung wird geladen</span>
      </main>
    );
  }
  if (!user) return <AuthView initialError={recovery.linkError} />;
  return <Dashboard key={user.id} uid={user.id} email={user.email ?? null} />;
}
