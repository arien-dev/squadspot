import { useState, type FormEvent } from 'react';
import { signOutUser, updatePassword } from '../lib/auth';
import { errorMessage } from '../lib/errors';
import { useI18n } from '../lib/i18n';
import { BrandMark } from './BrandMark';
import { ErrorBanner, Spinner } from './Feedback';
import { LanguageSwitch, ThemeToggle } from './HeaderControls';

/** Shown when the page was opened from a Supabase password reset e-mail. */
export function ResetPasswordView({ onDone }: { onDone: () => void }) {
  const { lang, t } = useI18n();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    if (password.length < 8) {
      setError(t('errPasswordMin8'));
      return;
    }
    if (password !== repeat) {
      setError(t('errPasswordRepeat'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await updatePassword(password);
      window.history.replaceState(null, '', window.location.pathname);
      onDone();
    } catch (cause) {
      setError(errorMessage(cause, lang));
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
        <div className="auth-top">
          <BrandMark />
          <div className="top-bar-actions">
            <LanguageSwitch />
            <ThemeToggle />
          </div>
        </div>
        <header className="auth-header">
          <h1 className="display">
            {t('resetHero1')}
            <br />
            {t('resetHero2')}
          </h1>
          <p className="lead">{t('resetLead')}</p>
        </header>

        <form className="glass auth-card" onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span className="field-label">{t('newPasswordLabelMin')}</span>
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
            <span className="field-label">{t('repeatPasswordLabel')}</span>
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
                <Spinner /> {t('busy')}
              </>
            ) : (
              t('resetSave')
            )}
          </button>

          <div className="auth-forgot">
            <button type="button" className="text-btn" onClick={handleCancel} disabled={loading}>
              {t('resetCancel')}
            </button>
          </div>
        </form>

        <p className="auth-note">{t('resetNote')}</p>
      </div>
    </main>
  );
}
