import { useI18n } from '../lib/i18n';
import type { Route } from '../lib/router';
import { useTheme } from '../lib/theme';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const label = theme === 'dark' ? t('themeToLight') : t('themeToDark');
  return (
    <button
      type="button"
      className={`icon-btn${className ? ` ${className}` : ''}`}
      onClick={toggleTheme}
      aria-label={label}
      title={label}
    >
      <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
    </button>
  );
}

export function LanguageSwitch({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div
      className={`lang-switch${className ? ` ${className}` : ''}`}
      role="group"
      aria-label={t('langToggleLabel')}
    >
      <button
        type="button"
        className={lang === 'de' ? 'is-active' : ''}
        aria-pressed={lang === 'de'}
        onClick={() => setLang('de')}
      >
        DE
      </button>
      <button
        type="button"
        className={lang === 'en' ? 'is-active' : ''}
        aria-pressed={lang === 'en'}
        onClick={() => setLang('en')}
      >
        EN
      </button>
    </div>
  );
}

/** Top-row controls used on auth, setup and legal pages. */
export function TopBar({ onNavigate }: { onNavigate: (to: Route) => void }) {
  const { t } = useI18n();
  return (
    <div className="top-bar-actions">
      <LanguageSwitch />
      <ThemeToggle />
      <button type="button" className="text-link" onClick={() => onNavigate('/')}>
        {t('backToApp')}
      </button>
    </div>
  );
}

/** Links to /impressum and /datenschutz. */
export function LegalFooter({ onNavigate }: { onNavigate: (to: Route) => void }) {
  const { t } = useI18n();
  return (
    <nav className="legal-footer" aria-label={t('footerLegalNav')}>
      <button type="button" className="text-btn" onClick={() => onNavigate('/impressum')}>
        {t('footerImpressum')}
      </button>
      <span aria-hidden="true">·</span>
      <button type="button" className="text-btn" onClick={() => onNavigate('/datenschutz')}>
        {t('footerPrivacy')}
      </button>
    </nav>
  );
}
