import { useI18n, type Lang } from '../lib/i18n';
import { useTheme, type ThemePreference } from '../lib/theme';

const THEME_OPTIONS: { value: ThemePreference; icon: string }[] = [
  { value: 'light', icon: '☀' },
  { value: 'dark', icon: '☾' },
  { value: 'system', icon: '◐' },
];

/** Compact language switch and light/dark/system switch. */
export function TopControls() {
  const { lang, setLang, t } = useI18n();
  const { preference, setPreference } = useTheme();

  const languages: { value: Lang; label: string }[] = [
    { value: 'de', label: 'DE' },
    { value: 'en', label: 'EN' },
  ];

  function themeLabel(value: ThemePreference): string {
    if (value === 'light') return t('controls.light');
    if (value === 'dark') return t('controls.dark');
    return t('controls.system');
  }

  return (
    <div className="top-controls">
      <div className="control-group" role="group" aria-label={t('controls.language')}>
        {languages.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`control-pill${lang === option.value ? ' is-active' : ''}`}
            aria-pressed={lang === option.value}
            onClick={() => setLang(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="control-group" role="group" aria-label={t('controls.theme')}>
        {THEME_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`control-pill${preference === option.value ? ' is-active' : ''}`}
            aria-pressed={preference === option.value}
            aria-label={themeLabel(option.value)}
            title={themeLabel(option.value)}
            onClick={() => setPreference(option.value)}
          >
            <span aria-hidden="true">{option.icon}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Full-width option pickers for the settings page. */
export function LanguagePicker() {
  const { lang, setLang, t } = useI18n();
  const options: { value: Lang; label: string }[] = [
    { value: 'de', label: 'Deutsch' },
    { value: 'en', label: 'English' },
  ];
  return (
    <div className="pill-group" role="group" aria-label={t('controls.language')}>
      {options.map((option) => (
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
  );
}

export function ThemePicker() {
  const { preference, setPreference } = useTheme();
  const { t } = useI18n();
  const options: { value: ThemePreference; label: string }[] = [
    { value: 'light', label: t('controls.light') },
    { value: 'dark', label: t('controls.dark') },
    { value: 'system', label: t('controls.system') },
  ];
  return (
    <div className="pill-group" role="group" aria-label={t('controls.theme')}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`pill${preference === option.value ? ' is-active' : ''}`}
          aria-pressed={preference === option.value}
          onClick={() => setPreference(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Footer with legal links, language/theme controls and the maker note. */
export function FooterLinks({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t } = useI18n();
  return (
    <footer className="site-footer">
      <nav className="footer-links" aria-label={t('settings.legalTitle')}>
        <a
          href="/impressum"
          onClick={(event) => {
            event.preventDefault();
            onNavigate('/impressum');
          }}
        >
          {t('footer.imprint')}
        </a>
        <span aria-hidden="true">·</span>
        <a
          href="/datenschutz"
          onClick={(event) => {
            event.preventDefault();
            onNavigate('/datenschutz');
          }}
        >
          {t('footer.privacy')}
        </a>
      </nav>
      <span className="footer-made">{t('footer.made')}</span>
    </footer>
  );
}
