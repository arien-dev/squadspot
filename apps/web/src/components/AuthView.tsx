import { useEffect, useRef, useState, type FormEvent } from 'react';
import { registerWithEmail, requestPasswordReset, signInWithEmail } from '../lib/auth';
import { rememberAuthError, takeAuthError } from '../lib/authFeedback';
import { errorMessage } from '../lib/errors';
import { BrandMark } from './BrandMark';
import { ErrorBanner, InfoBanner, Spinner } from './Feedback';

type AuthMode = 'login' | 'register';

export function AuthView({ initialError }: { initialError?: string | null }) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(() => takeAuthError() ?? initialError ?? null);
  const [info, setInfo] = useState<string | null>(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Surface an expired/invalid reset link even when the URL changed without a
  // full reload (hash-only navigation).
  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);

  function switchMode(next: AuthMode) {
    if (loading || next === mode) return;
    setMode(next);
    setError(null);
    setInfo(null);
    rememberAuthError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();

    let validationError: string | null = null;
    if (!trimmedEmail || !trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      validationError = 'Bitte gib eine gültige E-Mail-Adresse ein.';
    } else if (mode === 'register' && trimmedName.length < 2) {
      validationError = 'Der Anzeigename braucht mindestens 2 Zeichen.';
    } else if (mode === 'register' && password.length < 8) {
      validationError = 'Das Passwort braucht mindestens 8 Zeichen.';
    } else if (mode === 'login' && password.length === 0) {
      validationError = 'Bitte gib dein Passwort ein.';
    }
    if (validationError) {
      setError(validationError);
      setInfo(null);
      return;
    }

    setLoading(true);
    setError(null);
    setInfo(null);
    rememberAuthError(null);
    try {
      if (mode === 'login') {
        await signInWithEmail(trimmedEmail, password);
      } else {
        await registerWithEmail(trimmedName, trimmedEmail, password);
      }
      if (mountedRef.current) setLoading(false);
    } catch (cause) {
      const message = errorMessage(cause);
      if (mountedRef.current) {
        setError(message);
        setLoading(false);
      } else {
        rememberAuthError(message);
      }
    }
  }

  async function handlePasswordReset() {
    if (loading) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      setError('Gib zuerst deine E-Mail-Adresse ein.');
      setInfo(null);
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await requestPasswordReset(trimmedEmail);
      if (mountedRef.current) {
        setInfo('Wenn die Adresse existiert, ist eine Mail zum Zurücksetzen unterwegs.');
      }
    } catch (cause) {
      if (mountedRef.current) setError(errorMessage(cause));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-inner">
        <BrandMark />
        <header className="auth-header">
          <h1 className="display">
            Wo ist
            <br />
            dein Squad?
          </h1>
          <p className="lead">
            Live-Standorte für deine Leute. Präzise, pausierbar und ohne Lärm.
          </p>
        </header>

        <div className="pill-group auth-modes" role="tablist" aria-label="Anmeldemodus">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`pill${mode === 'login' ? ' is-active' : ''}`}
            onClick={() => switchMode('login')}
            disabled={loading}
          >
            Anmelden
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`pill${mode === 'register' ? ' is-active' : ''}`}
            onClick={() => switchMode('register')}
            disabled={loading}
          >
            Registrieren
          </button>
        </div>

        <form className="glass auth-card" onSubmit={handleSubmit} noValidate>
          {mode === 'register' && (
            <label className="field">
              <span className="field-label">Anzeigename</span>
              <input
                type="text"
                name="name"
                autoComplete="name"
                placeholder="Wie sollen dich deine Leute sehen?"
                value={displayName}
                onChange={(event) => {
                  setDisplayName(event.target.value.slice(0, 60));
                  setError(null);
                }}
                maxLength={60}
                disabled={loading}
              />
            </label>
          )}

          <label className="field">
            <span className="field-label">E-Mail</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              placeholder="du@example.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
              }}
              disabled={loading}
            />
          </label>

          <label className="field">
            <span className="field-label">
              {mode === 'register' ? 'Passwort (mind. 8 Zeichen)' : 'Passwort'}
            </span>
            <input
              type="password"
              name="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              placeholder="••••••••"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setError(null);
              }}
              disabled={loading}
            />
          </label>

          {error && <ErrorBanner message={error} />}
          {info && <InfoBanner message={info} />}

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? (
              <>
                <Spinner /> Bitte warten…
              </>
            ) : mode === 'login' ? (
              'Anmelden'
            ) : (
              'Konto erstellen'
            )}
          </button>

          {mode === 'login' && (
            <div className="auth-forgot">
              <button
                type="button"
                className="text-btn"
                onClick={handlePasswordReset}
                disabled={loading}
              >
                Passwort vergessen?
              </button>
            </div>
          )}
        </form>

        <p className="auth-note">
          Dein Standort wird nur mit deinen Squads geteilt. Pausieren stoppt das Teilen sofort.
          Ohne Update verschwindet dein Standort nach 24 Stunden. Standort teilen geht nur in der
          Android- und iOS-App.
        </p>
      </div>
    </main>
  );
}
