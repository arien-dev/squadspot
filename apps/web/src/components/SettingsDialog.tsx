import { useEffect, useState, type FormEvent } from 'react';
import { deleteAccount, updateDisplayName, type User } from '../lib/auth';
import { errorMessage, UserFacingError } from '../lib/errors';
import { useI18n } from '../lib/i18n';
import type { Route } from '../lib/router';
import { useTheme } from '../lib/theme';
import type { UserProfile } from '../lib/domain';
import { ErrorBanner, InfoBanner, Spinner } from './Feedback';
import { LanguageSwitch } from './HeaderControls';

interface SettingsDialogProps {
  uid: string;
  user: User;
  profile: UserProfile | null;
  onClose: () => void;
  onProfileChanged: () => void;
  onNavigate: (to: Route) => void;
}

export function SettingsDialog({
  uid,
  user,
  profile,
  onClose,
  onProfileChanged,
  onNavigate,
}: SettingsDialogProps) {
  const { lang, t } = useI18n();
  const { theme, setTheme } = useTheme();
  const [name, setName] = useState(profile?.displayName ?? '');
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameInfo, setNameInfo] = useState<string | null>(null);

  const [showDelete, setShowDelete] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmWord, setConfirmWord] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const hasEmailIdentity =
    user.identities?.some((identity) => identity.provider === 'email') ?? false;

  useEffect(() => {
    if (profile?.displayName) setName(profile.displayName);
  }, [profile?.displayName]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !savingName && !deleting) onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
    };
  }, [onClose, savingName, deleting]);

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingName || deleting) return;
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      setNameError(errorMessage(new UserFacingError('Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein.'), lang));
      setNameInfo(null);
      return;
    }
    setSavingName(true);
    setNameError(null);
    setNameInfo(null);
    try {
      await updateDisplayName(uid, trimmed);
      setNameInfo(t('nameSaved'));
      onProfileChanged();
    } catch (cause) {
      setNameError(errorMessage(cause, lang));
    } finally {
      setSavingName(false);
    }
  }

  async function handleDelete() {
    if (deleting) return;
    if (hasEmailIdentity && password.length === 0) {
      setDeleteError(errorMessage({ message: 'Bitte gib dein Passwort ein.' }, lang));
      return;
    }
    if (!hasEmailIdentity && confirmWord.trim().toUpperCase() !== t('deleteConfirmWord')) {
      setDeleteError(t('deleteWrongWord'));
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount(user, hasEmailIdentity ? password : null);
      onClose();
    } catch (cause) {
      setDeleteError(errorMessage(cause, lang));
      setDeleting(false);
    }
  }

  return (
    <div className="settings-overlay" role="dialog" aria-modal="true" aria-label={t('settingsTitle')}>
      <div className="glass settings-card">
        <header className="settings-head">
          <div>
            <div className="eyebrow">{t('settingsTitle').toUpperCase()}</div>
            <h2 className="card-title">{t('settingsSubtitle')}</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={t('close')}
            disabled={savingName || deleting}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </header>

        <section className="settings-section">
          <div className="section-head">
            <span className="eyebrow">{t('profileSection')}</span>
          </div>
          <form className="settings-form" onSubmit={handleSaveName} noValidate>
            <label className="field">
              <span className="field-label">{t('displayNameLabel')}</span>
              <input
                type="text"
                name="settingsName"
                autoComplete="name"
                value={name}
                maxLength={60}
                onChange={(event) => {
                  setName(event.target.value);
                  setNameError(null);
                  setNameInfo(null);
                }}
                disabled={savingName || deleting}
              />
            </label>
            {nameError && <ErrorBanner message={nameError} />}
            {nameInfo && <InfoBanner message={nameInfo} />}
            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={savingName || deleting}
            >
              {savingName ? (
                <>
                  <Spinner /> {t('saving')}
                </>
              ) : (
                t('saveName')
              )}
            </button>
          </form>
        </section>

        <section className="settings-section">
          <div className="section-head">
            <span className="eyebrow">{t('appearanceSection')}</span>
          </div>
          <div className="settings-row">
            <span className="settings-label">{t('languageLabel')}</span>
            <LanguageSwitch />
          </div>
          <div className="settings-row">
            <span className="settings-label">{t('themeLabel')}</span>
            <div className="pill-group theme-pills" role="group" aria-label={t('themeLabel')}>
              <button
                type="button"
                className={`pill${theme === 'light' ? ' is-active' : ''}`}
                aria-pressed={theme === 'light'}
                onClick={() => setTheme('light')}
              >
                {t('themeLight')}
              </button>
              <button
                type="button"
                className={`pill${theme === 'dark' ? ' is-active' : ''}`}
                aria-pressed={theme === 'dark'}
                onClick={() => setTheme('dark')}
              >
                {t('themeDark')}
              </button>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <div className="section-head">
            <span className="eyebrow">{t('accountSection')}</span>
          </div>
          <div className="settings-row">
            <span className="settings-label">{t('emailLabel')}</span>
            <span className="settings-value">{profile?.email || user.email || '–'}</span>
          </div>

          {!showDelete ? (
            <button
              type="button"
              className="text-btn danger-text"
              onClick={() => {
                setShowDelete(true);
                setPassword('');
                setConfirmWord('');
                setDeleteError(null);
              }}
              disabled={savingName || deleting}
            >
              {t('deleteAccount')}
            </button>
          ) : (
            <div className="delete-box">
              <h3 className="card-title">{t('deleteTitle')}</h3>
              <p className="hint">
                {hasEmailIdentity ? t('deleteWarningPassword') : t('deleteWarningOAuth')}
              </p>
              {hasEmailIdentity ? (
                <label className="field">
                  <span className="field-label">{t('deletePasswordLabel')}</span>
                  <input
                    type="password"
                    name="deletePassword"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setDeleteError(null);
                    }}
                    disabled={deleting}
                  />
                </label>
              ) : (
                <label className="field">
                  <span className="field-label">{t('deleteConfirmHint')}</span>
                  <input
                    type="text"
                    name="deleteConfirmWord"
                    autoComplete="off"
                    placeholder={t('deleteConfirmWord')}
                    value={confirmWord}
                    onChange={(event) => {
                      setConfirmWord(event.target.value);
                      setDeleteError(null);
                    }}
                    disabled={deleting}
                  />
                </label>
              )}
              {deleteError && <ErrorBanner message={deleteError} />}
              <div className="delete-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowDelete(false)}
                  disabled={deleting}
                >
                  {t('deleteCancel')}
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={handleDelete}
                  disabled={
                    deleting ||
                    (hasEmailIdentity
                      ? password.length === 0
                      : confirmWord.trim().toUpperCase() !== t('deleteConfirmWord'))
                  }
                >
                  {deleting ? (
                    <>
                      <Spinner /> {t('deleting')}
                    </>
                  ) : (
                    t('deleteConfirm')
                  )}
                </button>
              </div>
            </div>
          )}
        </section>

        <footer className="settings-foot">
          <span className="made-with">{t('madeWith')}</span>
          <div className="legal-links">
            <button type="button" className="text-btn" onClick={() => onNavigate('/impressum')}>
              {t('footerImpressum')}
            </button>
            <span aria-hidden="true">·</span>
            <button type="button" className="text-btn" onClick={() => onNavigate('/datenschutz')}>
              {t('footerPrivacy')}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
