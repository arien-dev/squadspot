import type { User } from '@supabase/supabase-js';
import { UserFacingError } from './errors';
import { supabase } from './supabase';

export type { User };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: normalizeEmail(email),
    password,
  });
  if (error) throw error;
}

/** Starts the Google OAuth flow through Supabase and returns to this page. */
export async function signInWithGoogle(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${window.location.pathname}`,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
}

export async function registerWithEmail(
  displayName: string,
  email: string,
  password: string,
): Promise<void> {
  const name = displayName.trim();
  if (name.length < 2 || name.length > 60) {
    throw new UserFacingError('err.nameLength');
  }
  if (password.length < 8) {
    throw new UserFacingError('err.passwordLength');
  }

  // The database trigger creates the profile row from options.data.display_name.
  const { data, error } = await supabase.auth.signUp({
    email: normalizeEmail(email),
    password,
    options: { data: { display_name: name } },
  });
  if (error) throw error;

  // Supabase returns an obfuscated user without identities when the address
  // is already registered.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new UserFacingError('err.emailUsed');
  }
  if (!data.session) {
    throw new UserFacingError('err.confirmEmail');
  }
}

/** URL the password reset e-mail should open: this page. */
export function passwordResetRedirectUrl(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), {
    redirectTo: passwordResetRedirectUrl(),
  });
  if (error) throw error;
}

export async function updatePassword(password: string): Promise<void> {
  if (password.length < 8) {
    throw new UserFacingError('err.passwordLength');
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export async function updateDisplayName(uid: string, displayName: string): Promise<void> {
  const name = displayName.trim();
  if (name.length < 2 || name.length > 60) {
    throw new UserFacingError('err.nameLength');
  }
  const { error } = await supabase.from('profiles').update({ display_name: name }).eq('id', uid);
  if (error) throw error;
}

export async function deleteOwnAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  // The auth user is gone; clear the local session as a best effort.
  try {
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Ignore: the session is invalid after deletion anyway.
  }
}

export async function signOutUser(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
