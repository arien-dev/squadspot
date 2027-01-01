import { usePreferences, type ThemePreference } from '../lib/preferences';

const THEME_OPTIONS: { value: ThemePreference; key: 'common.themeSystem' | 'common.themeLight' | 'common.themeDark' }[] = [
  { value: 'system', key: 'common.themeSystem' },
  { value: 'light', key: 'common.themeLight' },
  { value: 'dark', key: 'common.themeDark' },
];

export function LanguageSwitcher() {
  const { lang, setLang, t } = usePreferences();
  return (
    <div className="pill-group prefs-pills" role="group" aria-label={t('common.language')}>
      <button
        type="button"
        className={`pill${lang === 'de' ? ' is-active' : ''}`}
        aria-pressed={lang === 'de'}
        onClick={() => setLang('de')}
      >
        DE
      </button>
      <button
        type="button"
        className={`pill${lang === 'en' ? ' is-active' : ''}`}
        aria-pressed={lang === 'en'}
        onClick={() => setLang('en')}
      >
        EN
      </button>
    </div>
  );
}

export function ThemeSwitcher() {
  const { theme, setTheme, t } = usePreferences();
  return (
    <div
      className="pill-group prefs-pills"
      role="group"
      aria-label={t('common.theme')}
      title={t('common.themeSystemHint')}
    >
      {THEME_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`pill${theme === option.value ? ' is-active' : ''}`}
          aria-pressed={theme === option.value}
          onClick={() => setTheme(option.value)}
        >
          {t(option.key)}
        </button>
      ))}
    </div>
  );
}

/** Small top bar with language and theme switchers for auth and legal pages. */
export function PrefsTopBar() {
  return (
    <div className="prefs-topbar">
      <LanguageSwitcher />
      <ThemeSwitcher />
    </div>
  );
}

/** Icon-only quick toggle between light and dark for the app header. */
export function ThemeToggleButton() {
  const { theme, setTheme, t } = usePreferences();
  const resolvedDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    <button
      type="button"
      className="icon-btn"
      onClick={() => setTheme(resolvedDark ? 'light' : 'dark')}
      aria-label={t('common.themeToggle')}
      title={t('common.themeToggle')}
    >
      {resolvedDark ? (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <circle cx="12" cy="12" r="4.2" fill="currentColor" />
          <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M20.5 14.4A8.6 8.6 0 0 1 9.6 3.5a8.6 8.6 0 1 0 10.9 10.9Z"
            fill="currentColor"
          />
        </svg>
      )}
    </button>
  );
}

export function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.92l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28V6.63H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.37l4.01-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.63l4.01 3.09C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  );
}
