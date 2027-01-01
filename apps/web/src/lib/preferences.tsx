import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { detectLang, translate, type Lang, type MessageKey } from './i18n';

export type ThemePreference = 'system' | 'light' | 'dark';

const LANG_KEY = 'squadspot.lang';
const THEME_KEY = 'squadspot.theme';

function readLang(): Lang {
  try {
    const stored = window.localStorage.getItem(LANG_KEY);
    if (stored === 'de' || stored === 'en') return stored;
  } catch {
    // localStorage can be blocked.
  }
  return detectLang();
}

function readTheme(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === 'system' || stored === 'light' || stored === 'dark') return stored;
  } catch {
    // localStorage can be blocked.
  }
  return 'system';
}

/** Applies the theme to <html> so CSS can switch real light/dark tokens. */
export function applyTheme(theme: ThemePreference): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme === 'system' ? 'light dark' : theme;
}

/** Applies stored theme + language before React renders (avoids a flash). */
export function bootstrapPreferences(): void {
  applyTheme(readTheme());
  document.documentElement.lang = readLang();
}

export interface PreferencesValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang);
  const [theme, setThemeState] = useState<ThemePreference>(readTheme);

  useEffect(() => {
    applyTheme(theme);
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage failures; the theme still applies for this session.
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Ignore storage failures; the language still applies for this session.
    }
  }, [lang]);

  const setLang = useCallback((next: Lang) => setLangState(next), []);
  const setTheme = useCallback((next: ThemePreference) => setThemeState(next), []);
  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  );

  const value = useMemo<PreferencesValue>(
    () => ({ lang, setLang, theme, setTheme, t }),
    [lang, setLang, theme, setTheme, t],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesValue {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error('usePreferences must be used inside PreferencesProvider');
  return value;
}
