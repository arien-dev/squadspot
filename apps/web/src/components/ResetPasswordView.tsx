import { useState, type FormEvent } from 'react';
import { signOutUser, updatePassword } from '../lib/auth';
import { errorMessage } from '../lib/errors';
import { BrandMark } from './BrandMark';
import { ErrorBanner, Spinner } from './Feedback';

/** Shown when the page was opened from a Supabase password reset e-mail. */
export function ResetPasswordView({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    if (password.length < 8) {
      setError('Das Passwort braucht mindestens 8 Zeichen.');
      return;
    }
    if (password !== repeat) {
      setError('Die Passwörter stimmen nicht überein.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await updatePassword(password);
      window.history.replaceState(null, '', window.location.pathname);
      onDone();
    } catch (cause) {
      setError(errorMessage(cause));
      setLoading(false);
    }
  }

  async function handleCancel() {
    if (loading) return;
    setLoading(true);
    try {
      await signOutUser();
    } catch {
      // Signing out is best effort; the recovery view closes either way.
    }
    window.history.replaceState(null, '', window.location.pathname);
    onDone();
  }

  return (
    <main className="auth-page">
      <div className="auth-inner">
        <BrandMark />
        <header className="auth-header">
          <h1 className="display">
            Neues
            <br />
            Passwort.
          </h1>
          <p className="lead">Wähle ein neues Passwort für dein SquadSpot-Konto.</p>
        </header>

        <form className="glass auth-card" onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span className="field-label">Neues Passwort (mind. 8 Zeichen)</span>
            <input
              type="password"
              name="new-password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setError(null);
              }}
              disabled={loading}
            />
          </label>

          <label className="field">
            <span className="field-label">Passwort wiederholen</span>
            <input
              type="password"
              name="repeat-password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={repeat}
              onChange={(event) => {
                setRepeat(event.target.value);
                setError(null);
              }}
              disabled={loading}
            />
          </label>

          {error && <ErrorBanner message={error} />}

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? (
              <>
                <Spinner /> Bitte warten…
              </>
            ) : (
              'Passwort speichern'
            )}
          </button>

          <div className="auth-forgot">
            <button type="button" className="text-btn" onClick={handleCancel} disabled={loading}>
              Abbrechen
            </button>
          </div>
        </form>

        <p className="auth-note">
          Tipp: Der Link aus der E-Mail ist nur begrenzt gültig. Falls er abgelaufen ist, fordere
          auf der Anmeldeseite einfach eine neue E-Mail an.
        </p>
      </div>
    </main>
  );
}
