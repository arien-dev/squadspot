import { useEffect, useState } from 'react';

/** Simple pathname router for the static web app (no server needed). */
export function normalizePath(pathname: string): string {
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

export function currentPath(): string {
  return normalizePath(window.location.pathname);
}

export function navigate(to: string, replace = false): void {
  if (replace) window.history.replaceState(null, '', to);
  else window.history.pushState(null, '', to);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo(0, 0);
}

export function usePath(): string {
  const [path, setPath] = useState(currentPath);

  useEffect(() => {
    const update = () => setPath(currentPath());
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);

  return path;
}

export type LegalPage = 'imprint' | 'privacy';

/** Returns the legal page for a path or null. `/datenschutz/impressum` is an alias. */
export function legalPageForPath(path: string): LegalPage | null {
  if (path === '/impressum' || path === '/datenschutz/impressum') return 'imprint';
  if (path === '/datenschutz') return 'privacy';
  return null;
}

export const LEGAL_PATHS: Record<LegalPage, string> = {
  imprint: '/impressum',
  privacy: '/datenschutz',
};

export const SETTINGS_PATH = '/einstellungen';

export function isSettingsPath(path: string): boolean {
  return path === SETTINGS_PATH || path === '/settings';
}
