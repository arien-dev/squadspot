import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { deleteAccount, updateDisplayName } from '../lib/auth';
import { prepareAvatarImage, removeOwnAvatar, uploadPreparedAvatar } from '../lib/avatars';
import { initialsFromDisplayName } from '../lib/domain';
import { errorMessage } from '../lib/errors';
import type { Lang } from '../lib/i18n';
import { usePreferences } from '../lib/preferences';
import { LEGAL_PATHS, navigate } from '../lib/router';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';
import { ErrorBanner, InfoBanner, Spinner } from './Feedback';
import { ThemeSwitcher } from './PreferencesControls';

interface SettingsViewProps {
  uid: string;
  email: string | null;
  hasEmailLogin: boolean;
  displayName: string;
  avatarPath: string | null;
  onProfileChanged: () => void;
  onBack: () => void;
}

const LANG_OPTIONS: { value: Lang; label: string }[] = [
  { value: 'de', label: 'Deutsch' },
  { value: 'en', label: 'English' },
];

export function SettingsView({
  uid,
  email,
  hasEmailLogin,
  displayName,
  avatarPath,
  onProfileChanged,
  onBack,
}: SettingsViewProps) {
  const { lang, setLang, t } = usePreferences();
  const [name, setName] = useState(displayName);
  const [nameDirty, setNameDirty] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameInfo, setNameInfo] = useState<string | null>(null);

  const [storedAvatarPath, setStoredAvatarPath] = useState<string | null>(avatarPath);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarInfo, setAvatarInfo] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!nameDirty && displayName) setName(displayName);
  }, [displayName, nameDirty]);

  useEffect(() => {
    setStoredAvatarPath(avatarPath);
  }, [avatarPath]);

  async function handleAvatarFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Reset so picking the same file again still fires a change event.
    input.value = '';
    if (!file || avatarBusy) return;
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarInfo(null);
    let previewUrl: string | null = null;
    try {
      const blob = await prepareAvatarImage(file);
      previewUrl = URL.createObjectURL(blob);
      setAvatarPreview(previewUrl);
      const nextPath = await uploadPreparedAvatar(uid, storedAvatarPath, blob);
      setStoredAvatarPath(nextPath);
      setAvatarInfo(t('settings.avatarSaved'));
      onProfileChanged();
    } catch (cause) {
      setAvatarError(errorMessage(cause, lang));
    } finally {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setAvatarPreview(null);
      setAvatarBusy(false);
    }
  }

  async function handleAvatarRemove() {
    if (avatarBusy || !storedAvatarPath) return;
    setAvatarBusy(true);
    setAvatarError(null);
    setAvatarInfo(null);
    try {
      await removeOwnAvatar(uid, storedAvatarPath);
      setStoredAvatarPath(null);
      setAvatarInfo(t('settings.avatarRemoved'));
      onProfileChanged();
    } catch (cause) {
      setAvatarError(errorMessage(cause, lang));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingName) return;
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      setNameError(t('settings.nameErr'));
      setNameInfo(null);
      return;
    }
    setSavingName(true);
    setNameError(null);
    setNameInfo(null);
    try {
      await updateDisplayName(uid, trimmed);
      setName(trimmed);
      setNameDirty(false);
      setNameInfo(t('settings.nameSaved'));
    } catch (cause) {
      setNameError(errorMessage(cause, lang));
    } finally {
      setSavingName(false);
    }
  }

  function startDelete() {
    if (deleting) return;
    setDeleteError(null);
    if (hasEmailLogin && password.length === 0) {
      setDeleteError(t('settings.deleteNeedPassword'));
      return;
    }
    setConfirming(true);
  }

  async function handleDelete() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount(email, hasEmailLogin ? password : null, storedAvatarPath);
      // The auth listener in App switches to the sign-in view.
    } catch (cause) {
      setDeleteError(errorMessage(cause, lang));
      setDeleting(false);
      setConfirming(false);
    }
  }

  return (
    <main className="settings-page">
      <div className="settings-inner">
        <div className="settings-topbar">
          <BrandMark compact />
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            ← {t('common.backShort')}
          </button>
        </div>

        <header className="settings-header">
          <div className="eyebrow">{t('settings.eyebrow')}</div>
          <h1 className="display">{t('settings.title')}</h1>
          <p className="lead">{t('settings.subtitle')}</p>
        </header>

        <section className="glass settings-card" aria-labelledby="settings-profile">
          <div className="eyebrow" id="settings-profile">
            {t('settings.profileEyebrow')}
          </div>
          <div className="avatar-editor">
            {avatarPreview ? (
              <span className="avatar avatar-lg has-image" aria-hidden="true">
                <img src={avatarPreview} alt="" />
              </span>
            ) : (
              <Avatar
                initials={initialsFromDisplayName(name.trim() || displayName || '?')}
                avatarPath={storedAvatarPath}
                size="lg"
              />
            )}
            <div className="avatar-actions">
              <div>
                <div className="field-label">{t('settings.avatarLabel')}</div>
                <p className="hint">{t('settings.avatarHint')}</p>
              </div>
              <div className="avatar-buttons">
                <label className={`btn btn-secondary btn-sm avatar-file-btn${avatarBusy ? ' is-busy' : ''}`}>
                  {avatarBusy ? (
                    <>
                      <Spinner /> {t('settings.avatarWorking')}
                    </>
                  ) : (
                    t(storedAvatarPath ? 'settings.avatarChange' : 'settings.avatarChoose')
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarFile}
                    disabled={avatarBusy}
                  />
                </label>
                {storedAvatarPath && (
                  <button
                    type="button"
                    className="text-btn"
                    onClick={handleAvatarRemove}
                    disabled={avatarBusy}
                  >
                    {t('settings.avatarRemove')}
                  </button>
                )}
              </div>
              {avatarError && <ErrorBanner message={avatarError} />}
              {avatarInfo && <InfoBanner message={avatarInfo} />}
            </div>
          </div>
          <form className="settings-form" onSubmit={handleSaveName} noValidate>
            <label className="field">
              <span className="field-label">{t('settings.displayName')}</span>
              <input
                type="text"
                name="displayName"
                autoComplete="name"
                placeholder={t('settings.displayNamePlaceholder')}
                value={name}
                onChange={(event) => {
                  setName(event.target.value.slice(0, 60));
                  setNameDirty(true);
                  setNameError(null);
                  setNameInfo(null);
                }}
                maxLength={60}
                disabled={savingName}
              />
            </label>
            {email && <p className="hint">{email}</p>}
            {nameError && <ErrorBanner message={nameError} />}
            {nameInfo && <InfoBanner message={nameInfo} />}
            <button type="submit" className="btn btn-primary" disabled={savingName}>
              {savingName ? (
                <>
                  <Spinner /> {t('common.working')}
                </>
              ) : (
                t('settings.saveName')
              )}
            </button>
          </form>
        </section>

        <section className="glass settings-card" aria-labelledby="settings-appearance">
          <div className="eyebrow" id="settings-appearance">
            {t('settings.appearanceEyebrow')}
          </div>
          <div className="pref-row">
            <span className="pref-label">{t('settings.themeLabel')}</span>
            <ThemeSwitcher />
          </div>
          <div className="pref-row">
            <span className="pref-label">{t('settings.languageLabel')}</span>
            <div className="pill-group prefs-pills" role="group" aria-label={t('common.language')}>
              {LANG_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`pill${lang === option.value ? ' is-active' : ''}`}
                  aria-pressed={lang === option.value}
                  onClick={() => setLang(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="glass settings-card" aria-labelledby="settings-legal">
          <div className="eyebrow" id="settings-legal">
            {t('settings.legalEyebrow')}
          </div>
          <div className="settings-links">
            <button
              type="button"
              className="link-row"
              onClick={() => navigate(LEGAL_PATHS.privacy)}
            >
              <span>{t('settings.privacy')}</span>
              <span aria-hidden="true">→</span>
            </button>
            <button
              type="button"
              className="link-row"
              onClick={() => navigate(LEGAL_PATHS.imprint)}
            >
              <span>{t('settings.imprint')}</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
          <p className="made-with">{t('common.madeWith')}</p>
        </section>

        <section className="glass settings-card danger-card" aria-labelledby="settings-danger">
          <div className="eyebrow" id="settings-danger">
            {t('settings.dangerEyebrow')}
          </div>
          <h2 className="card-title">{t('settings.deleteTitle')}</h2>
          <p className="hint">{hasEmailLogin ? t('settings.deleteBody') : t('settings.deleteOAuthNote')}</p>

          {hasEmailLogin && !confirming && (
            <label className="field">
              <span className="field-label">{t('settings.deletePassword')}</span>
              <input
                type="password"
                name="delete-password"
                autoComplete="current-password"
                placeholder={t('settings.deletePasswordPlaceholder')}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setDeleteError(null);
                }}
                disabled={deleting}
              />
            </label>
          )}

          {deleteError && <ErrorBanner message={deleteError} />}

          {!confirming ? (
            <button type="button" className="btn btn-danger" onClick={startDelete} disabled={deleting}>
              {t('settings.deleteButton')}
            </button>
          ) : (
            <div className="confirm-box" role="alertdialog" aria-label={t('settings.deleteConfirm')}>
              <p className="confirm-text">{t('settings.deleteConfirm')}</p>
              <div className="confirm-actions">
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  {deleting ? (
                    <>
                      <Spinner /> {t('settings.deleting')}
                    </>
                  ) : (
                    t('settings.deleteYes')
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setConfirming(false)}
                  disabled={deleting}
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
