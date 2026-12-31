import { AuthView } from './components/AuthView';
import { BrandMark } from './components/BrandMark';
import { ConfigMissing } from './components/ConfigMissing';
import { Dashboard } from './components/Dashboard';
import { Spinner } from './components/Feedback';
import { useAuthUser } from './hooks/useAuthUser';
import { isFirebaseConfigured } from './lib/config';

export default function App() {
  if (!isFirebaseConfigured) return <ConfigMissing />;
  return <AuthGate />;
}

function AuthGate() {
  const user = useAuthUser();

  if (user === undefined) {
    return (
      <main className="splash-page">
        <BrandMark />
        <Spinner />
        <span className="sr-only">Anmeldung wird geladen</span>
      </main>
    );
  }
  if (!user) return <AuthView />;
  return <Dashboard key={user.uid} uid={user.uid} email={user.email} />;
}
