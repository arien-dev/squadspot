import { useEffect, useState } from 'react';
import { initialUrlAuthParams, supabase } from '../lib/supabase';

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

function hasRecoveryParams(): boolean {
  return (
    hasRecoveryType(initialUrlAuthParams.hash, initialUrlAuthParams.search) ||
    hasRecoveryType(window.location.hash, window.location.search)
  );
}

/**
 * True while the page was opened from a password reset e-mail. Supabase Auth
 * consumes the token in the URL and fires PASSWORD_RECOVERY.
 */
export function usePasswordRecovery(): [boolean, () => void] {
  const [recovering, setRecovering] = useState(hasRecoveryParams);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
    });
    const onHashChange = () => {
      if (hasRecoveryType(window.location.hash, window.location.search)) setRecovering(true);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      data.subscription.unsubscribe();
    };
  }, []);

  return [recovering, () => setRecovering(false)];
}
