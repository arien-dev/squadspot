import { useEffect, useRef, useState, type FormEvent } from 'react';
import { registerWithEmail, requestPasswordReset, signInWithEmail, signInWithGoogle } from '../lib/auth';
import { rememberAuthError, takeAuthError } from '../lib/authFeedback';
import { errorMessage } from '../lib/errors';
import { useI18n } from '../lib/i18n';
import type { Route } from '../lib/router';
import { BrandMark } from './BrandMark';
import { ErrorBanner, InfoBanner, Spinner } from './Feedback';
import { LanguageSwitch, LegalFooter, ThemeToggle } from './HeaderControls';

type AuthMode = 'login' | 'register';

export function AuthView({
  initialError,
  onNavigate,
}: {
  initialError?: string | null;
  onNavigate: (to: Route) => void;
}) {
  const { lang, t } = useI18n();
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

  async function handleGoogle() {
    if (loading) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await signInWithGoogle();
      // The browser leaves the page for the Google consent screen.
    } catch (cause) {
      if (mountedRef.current) {
        setError(errorMessage(cause, lang));
        setLoading(false);
      }
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();

    let validationError: string | null = null;
    if (!trimmedEmail || !trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      validationError = t('errInvalidEmail');
    } else if (mode === 'register' && trimmedName.length < 2) {
      validationError = t('errNameMin2');
    } else if (mode === 'register' && password.length < 8) {
      validationError = t('errPasswordMin8');
    } else if (mode === 'login' && password.length === 0) {
      validationError = t('errPasswordMissing');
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

  async function handlePasswordReset() {
    if (loading) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      setError(t('errEmailFirst'));
      setInfo(null);
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await requestPasswordReset(trimmedEmail);
      if (mountedRef.current) setInfo(t('infoResetSent'));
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
          <div className="top-bar-actions">
            <LanguageSwitch />
            <ThemeToggle />
          </div>
        </div>
        <header className="auth-header">
          <h1 className="display">
            {t('authHeroLine1')}
            <br />
            {t('authHeroLine2')}
          </h1>
          <p className="lead">{t('authLead')}</p>
        </header>

        <div className="pill-group auth-modes" role="tablist" aria-label={t('authModesAria')}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`pill${mode === 'login' ? ' is-active' : ''}`}
            onClick={() => switchMode('login')}
            disabled={loading}
          >
            {t('tabLogin')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`pill${mode === 'register' ? ' is-active' : ''}`}
            onClick={() => switchMode('register')}
            disabled={loading}
          >
            {t('tabRegister')}
          </button>
        </div>

        <div className="glass auth-card">
          <button
            type="button"
            className="btn btn-google btn-block"
            onClick={handleGoogle}
            disabled={loading}
          >
            <span className="google-mark" aria-hidden="true">
              G
            </span>
            {t('googleButton')}
          </button>

          <div className="auth-divider">
            <span>{t('authDivider')}</span>
          </div>

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {mode === 'register' && (
              <label className="field">
                <span className="field-label">{t('displayNameLabel')}</span>
                <input
                  type="text"
                  name="name"
                  autoComplete="name"
                  placeholder={t('displayNamePlaceholder')}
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
              <span className="field-label">{t('emailLabel')}</span>
              <input
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                placeholder={t('emailPlaceholder')}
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
                {mode === 'register' ? t('passwordLabelMin') : t('passwordLabel')}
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
                  <Spinner /> {t('busy')}
                </>
              ) : mode === 'login' ? (
                t('submitLogin')
              ) : (
                t('submitRegister')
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
                  {t('forgotPassword')}
                </button>
              </div>
            )}
          </form>
        </div>

        <p className="auth-note">{t('authNote')}</p>
        <LegalFooter onNavigate={onNavigate} />
      </div>
    </main>
  );
}
