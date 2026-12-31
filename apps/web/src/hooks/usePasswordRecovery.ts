import { useEffect, useState } from 'react';
import { initialUrlAuthParams, supabase } from '../lib/supabase';

export const RESET_LINK_ERROR =
  'Der Link ist ungültig oder abgelaufen. Fordere auf der Anmeldeseite eine neue E-Mail an.';

export interface PasswordRecoveryState {
  /** True while the page was opened from a valid password reset link. */
  recovering: boolean;
  /** Message when Supabase redirected back with an expired or invalid link. */
  linkError: string | null;
  dismiss: () => void;
}

function hasRecoveryType(hash: string, search: string): boolean {
  try {
    const hashParams = new URLSearchParams(hash.replace(/^#/, ''));
    if (hashParams.get('type') === 'recovery') return true;
    const searchParams = new URLSearchParams(search);
    return searchParams.get('type') === 'recovery';
  } catch {
    return false;
  }
}

function readResetLinkError(hash: string, search: string): string | null {
  try {
    for (const raw of [hash.replace(/^#/, ''), search]) {
      const params = new URLSearchParams(raw);
      if (params.has('error') || params.has('error_code')) return RESET_LINK_ERROR;
    }
  } catch {
    // Ignore malformed URLs.
  }
  return null;
}

/** Removes Supabase auth error parameters so a reload starts clean. */
function clearAuthErrorsFromUrl(): void {
  const url = new URL(window.location.href);
  for (const key of ['error', 'error_code', 'error_description', 'error_code_description']) {
    url.searchParams.delete(key);
  }
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
  if (hashParams.has('error') || hashParams.has('error_code')) url.hash = '';
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

function hasRecoveryParams(): boolean {
  return (
    hasRecoveryType(initialUrlAuthParams.hash, initialUrlAuthParams.search) ||
    hasRecoveryType(window.location.hash, window.location.search)
  );
}

/**
 * Handles the URL Supabase redirects to for password resets. Valid links set
 * `recovering` (the SDK consumes the token and fires PASSWORD_RECOVERY);
 * expired or invalid links carry `error` / `error_code` and surface a message
 * on the sign-in view.
 */
export function usePasswordRecovery(): PasswordRecoveryState {
  const [recovering, setRecovering] = useState(hasRecoveryParams);
  const [linkError, setLinkError] = useState<string | null>(() =>
    readResetLinkError(initialUrlAuthParams.hash, initialUrlAuthParams.search),
  );

  useEffect(() => {
    const initialError =
      readResetLinkError(initialUrlAuthParams.hash, initialUrlAuthParams.search) ??
      readResetLinkError(window.location.hash, window.location.search);
    if (initialError) clearAuthErrorsFromUrl();

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
    });
    const onHashChange = () => {
      if (hasRecoveryType(window.location.hash, window.location.search)) setRecovering(true);
      const currentError = readResetLinkError(window.location.hash, window.location.search);
      if (currentError) {
        setLinkError(currentError);
        clearAuthErrorsFromUrl();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      data.subscription.unsubscribe();
    };
  }, []);

  return {
    recovering,
    linkError,
    dismiss: () => {
      setRecovering(false);
      setLinkError(null);
    },
  };
}
