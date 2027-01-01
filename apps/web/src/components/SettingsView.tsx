import { useEffect, useState, type FormEvent } from 'react';
import {
  deleteOwnAccount,
  signOutUser,
  updateDisplayName,
  updatePassword,
} from '../lib/auth';
import { errorMessage } from '../lib/errors';
import { useI18n } from '../lib/i18n';
import { useRouter } from '../lib/router';
import { ErrorBanner, InfoBanner, Spinner } from './Feedback';
import { LanguagePicker, ThemePicker } from './TopControls';

interface SettingsViewProps {
  uid: string;
  email: string | null;
  displayName: string;
  onNameUpdated: () => void;
  onBack: () => void;
}

export function SettingsView({
  uid,
  email,
  displayName,
  onNameUpdated,
  onBack,
}: SettingsViewProps) {
  const { lang, t } = useI18n();
  const { navigate } = useRouter();

  const [name, setName] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameInfo, setNameInfo] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordInfo, setPasswordInfo] = useState<string | null>(null);

  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setName(displayName);
  }, [displayName]);

  const expectedConfirm = lang === 'en' ? 'DELETE' : 'LÖSCHEN';

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingName) return;
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      setNameError(t('settings.errName'));
      setNameInfo(null);
      return;
    }
    setSavingName(true);
    setNameError(null);
    setNameInfo(null);
    try {
      await updateDisplayName(uid, trimmed);
      setName(trimmed);
      setNameInfo(t('settings.nameSaved'));
      onNameUpdated();
    } catch (cause) {
      setNameError(errorMessage(cause, lang));
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPassword) return;
    if (password.length < 8) {
      setPasswordError(t('settings.errPasswordLength'));
      setPasswordInfo(null);
      return;
    }
    if (password !== repeat) {
      setPasswordError(t('settings.errPasswordMismatch'));
      setPasswordInfo(null);
      return;
    }
    setSavingPassword(true);
    setPasswordError(null);
    setPasswordInfo(null);
    try {
      await updatePassword(password);
      setPassword('');
      setRepeat('');
      setPasswordInfo(t('settings.passwordSaved'));
    } catch (cause) {
      setPasswordError(errorMessage(cause, lang));
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleDelete() {
    if (deleting) return;
    if (confirmText.trim().toUpperCase() !== expectedConfirm) {
      setDeleteError(t('settings.errDeleteConfirm'));
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteOwnAccount();
      // The auth listener switches the app back to the sign-in view.
    } catch (cause) {
      setDeleteError(errorMessage(cause, lang));
      setDeleting(false);
    }
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOutUser();
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <main className="settings-page">
      <div className="settings-inner">
        <button type="button" className="text-btn settings-back" onClick={onBack}>
          ← {t('settings.back')}
        </button>

        <header className="settings-header">
          <div className="eyebrow">SQUADSPOT</div>
          <h1 className="display">{t('settings.title')}</h1>
          <p className="lead">{t('settings.subtitle')}</p>
        </header>

        <section className="glass settings-card" aria-label={t('settings.profileTitle')}>
          <div className="eyebrow">{t('settings.profileTitle')}</div>
          <form className="settings-form" onSubmit={handleSaveName} noValidate>
            <label className="field">
              <span className="field-label">{t('settings.nameLabel')}</span>
              <input
                type="text"
                name="displayName"
                autoComplete="name"
                placeholder={t('settings.namePlaceholder')}
                value={name}
                onChange={(event) => {
                  setName(event.target.value.slice(0, 60));
                  setNameError(null);
                  setNameInfo(null);
                }}
                maxLength={60}
                disabled={savingName}
              />
            </label>
            {nameError && <ErrorBanner message={nameError} />}
            {nameInfo && <InfoBanner message={nameInfo} />}
            <button type="submit" className="btn btn-primary btn-block" disabled={savingName}>
              {savingName ? (
                <>
                  <Spinner /> {t('settings.saving')}
                </>
              ) : (
                t('settings.save')
              )}
            </button>
          </form>
          <div className="settings-row">
            <span className="field-label">{t('settings.emailLabel')}</span>
            <span className="settings-value">{email || '–'}</span>
          </div>
        </section>

        <section className="glass settings-card" aria-label={t('settings.passwordTitle')}>
          <div className="eyebrow">{t('settings.passwordTitle')}</div>
          <p className="hint">{t('settings.passwordHint')}</p>
          <form className="settings-form" onSubmit={handleChangePassword} noValidate>
            <label className="field">
              <span className="field-label">{t('settings.newPassword')}</span>
              <input
                type="password"
                name="new-password"
                autoComplete="new-password"
                placeholder="••••••••"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setPasswordError(null);
                  setPasswordInfo(null);
                }}
                disabled={savingPassword}
              />
            </label>
            <label className="field">
              <span className="field-label">{t('settings.repeatPassword')}</span>
              <input
                type="password"
                name="repeat-password"
                autoComplete="new-password"
                placeholder="••••••••"
                value={repeat}
                onChange={(event) => {
                  setRepeat(event.target.value);
                  setPasswordError(null);
                  setPasswordInfo(null);
                }}
                disabled={savingPassword}
              />
            </label>
            {passwordError && <ErrorBanner message={passwordError} />}
            {passwordInfo && <InfoBanner message={passwordInfo} />}
            <button type="submit" className="btn btn-secondary btn-block" disabled={savingPassword}>
              {savingPassword ? (
                <>
                  <Spinner /> {t('settings.saving')}
                </>
              ) : (
                t('settings.passwordSave')
              )}
            </button>
          </form>
        </section>

        <section className="glass settings-card" aria-label={t('settings.languageTitle')}>
          <div className="eyebrow">{t('settings.languageTitle')}</div>
          <p className="hint">{t('settings.languageHint')}</p>
          <LanguagePicker />
          <div className="eyebrow settings-subhead">{t('settings.themeTitle')}</div>
          <p className="hint">{t('settings.themeHint')}</p>
          <ThemePicker />
        </section>

        <section className="glass settings-card" aria-label={t('settings.legalTitle')}>
          <div className="eyebrow">{t('settings.legalTitle')}</div>
          <p className="hint">{t('settings.legalHint')}</p>
          <div className="settings-links">
            <a
              href="/impressum"
              onClick={(event) => {
                event.preventDefault();
                navigate('/impressum');
              }}
            >
              {t('footer.imprint')}
            </a>
            <a
              href="/datenschutz"
              onClick={(event) => {
                event.preventDefault();
                navigate('/datenschutz');
              }}
            >
              {t('footer.privacy')}
            </a>
          </div>
          <div className="settings-divider" />
          <div className="eyebrow">{t('settings.aboutTitle')}</div>
          <p className="settings-made">{t('settings.made')}</p>
        </section>

        <section className="glass settings-card" aria-label={t('settings.accountTitle')}>
          <div className="eyebrow">{t('settings.accountTitle')}</div>
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? (
              <>
                <Spinner /> {t('dash.signingOut')}
              </>
            ) : (
              t('settings.signOut')
            )}
          </button>

          <div className="settings-divider" />

          <div className="eyebrow danger-title">{t('settings.dangerTitle')}</div>
          <p className="hint">{t('settings.dangerHint')}</p>
          {deleteError && <ErrorBanner message={deleteError} />}
          <label className="field">
            <span className="field-label">{t('settings.deleteConfirmLabel')}</span>
            <input
              type="text"
              name="delete-confirm"
              placeholder={expectedConfirm}
              value={confirmText}
              onChange={(event) => {
                setConfirmText(event.target.value);
                setDeleteError(null);
              }}
              autoComplete="off"
              disabled={deleting}
            />
          </label>
          <p className="hint">{t('settings.deleteConfirmHint')}</p>
          <button
            type="button"
            className="btn btn-danger btn-block"
            onClick={handleDelete}
            disabled={deleting}
          >
            {deleting ? (
              <>
                <Spinner /> {t('settings.deleting')}
              </>
            ) : (
              t('settings.deleteFinal')
            )}
          </button>
        </section>
      </div>
    </main>
  );
}
