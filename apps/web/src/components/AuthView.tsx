import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  registerWithEmail,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/auth';
import { rememberAuthError, takeAuthError } from '../lib/authFeedback';
import { errorMessage } from '../lib/errors';
import { useI18n } from '../lib/i18n';
import { useRouter } from '../lib/router';
import { BrandMark } from './BrandMark';
import { ErrorBanner, InfoBanner, Spinner } from './Feedback';
import { FooterLinks, TopControls } from './TopControls';

type AuthMode = 'login' | 'register';

export function AuthView({ initialError }: { initialError?: string | null }) {
  const { lang, t } = useI18n();
  const { navigate } = useRouter();
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(() => takeAuthError() ?? initialError ?? null);
  const [info, setInfo] = useState<string | null>(null);
  const mountedRef = useRef(false);

  const busy = loading || googleLoading;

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
    if (busy || next === mode) return;
    setMode(next);
    setError(null);
    setInfo(null);
    rememberAuthError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();

    let validationError: string | null = null;
    if (!trimmedEmail || !trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      validationError = t('auth.errEmail');
    } else if (mode === 'register' && trimmedName.length < 2) {
      validationError = t('auth.errName');
    } else if (mode === 'register' && password.length < 8) {
      validationError = t('auth.errPasswordLength');
    } else if (mode === 'login' && password.length === 0) {
      validationError = t('auth.errPasswordEmpty');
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
      const message = errorMessage(cause, lang);
      if (mountedRef.current) {
        setError(message);
        setLoading(false);
      } else {
        rememberAuthError(message);
      }
    }
  }

  async function handleGoogle() {
    if (busy) return;
    setGoogleLoading(true);
    setError(null);
    setInfo(null);
    rememberAuthError(null);
    try {
      await signInWithGoogle();
      // The browser redirects to Google; keep the spinner until that happens.
    } catch (cause) {
      if (mountedRef.current) {
        setError(errorMessage(cause, lang));
        setGoogleLoading(false);
      }
    }
  }

  async function handlePasswordReset() {
    if (busy) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      setError(t('auth.errEmailFirst'));
      setInfo(null);
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await requestPasswordReset(trimmedEmail);
      if (mountedRef.current) {
        setInfo(t('auth.resetInfo'));
      }
    } catch (cause) {
      if (mountedRef.current) setError(errorMessage(cause, lang));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-inner">
        <div className="auth-top">
          <BrandMark />
          <TopControls />
        </div>
        <header className="auth-header">
          <h1 className="display">
            {t('auth.title1')}
            <br />
            {t('auth.title2')}
          </h1>
          <p className="lead">{t('auth.lead')}</p>
        </header>

        <div className="pill-group auth-modes" role="tablist" aria-label={t('auth.tabLogin')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`pill${mode === 'login' ? ' is-active' : ''}`}
            onClick={() => switchMode('login')}
            disabled={busy}
          >
            {t('auth.tabLogin')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`pill${mode === 'register' ? ' is-active' : ''}`}
            onClick={() => switchMode('register')}
            disabled={busy}
          >
            {t('auth.tabRegister')}
          </button>
        </div>

        <form className="glass auth-card" onSubmit={handleSubmit} noValidate>
          {mode === 'register' && (
            <label className="field">
              <span className="field-label">{t('auth.nameLabel')}</span>
              <input
                type="text"
                name="name"
                autoComplete="name"
                placeholder={t('auth.namePlaceholder')}
                value={displayName}
                onChange={(event) => {
                  setDisplayName(event.target.value.slice(0, 60));
                  setError(null);
                }}
                maxLength={60}
                disabled={busy}
              />
            </label>
          )}

          <label className="field">
            <span className="field-label">{t('auth.emailLabel')}</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              placeholder={t('auth.emailPlaceholder')}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
              }}
              disabled={busy}
            />
          </label>

          <label className="field">
            <span className="field-label">
              {mode === 'register' ? t('auth.passwordRegisterLabel') : t('auth.passwordLabel')}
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
              disabled={busy}
            />
          </label>

          {error && <ErrorBanner message={error} />}
          {info && <InfoBanner message={info} />}

          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {loading ? (
              <>
                <Spinner /> {t('auth.waiting')}
              </>
            ) : mode === 'login' ? (
              t('auth.submitLogin')
            ) : (
              t('auth.submitRegister')
            )}
          </button>

          {mode === 'login' && (
            <div className="auth-forgot">
              <button
                type="button"
                className="text-btn"
                onClick={handlePasswordReset}
                disabled={busy}
              >
                {t('auth.forgot')}
              </button>
            </div>
          )}

          <div className="auth-divider" aria-hidden="true">
            <span />
            <em>{t('auth.or')}</em>
            <span />
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-block google-btn"
            onClick={handleGoogle}
            disabled={busy}
          >
            {googleLoading ? (
              <>
                <Spinner /> {t('auth.waiting')}
              </>
            ) : (
              <>
                <span className="google-g" aria-hidden="true">
                  G
                </span>
                {t('auth.google')}
              </>
            )}
          </button>
        </form>

        <p className="auth-note">{t('auth.note')}</p>

        <FooterLinks onNavigate={navigate} />
      </div>
    </main>
  );
}
