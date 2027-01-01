import type { User } from '@supabase/supabase-js';
import { deleteAvatarObject } from './avatars';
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

/** Starts Google OAuth through Supabase. The browser leaves the page on success. */
export async function signInWithGoogle(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: passwordResetRedirectUrl(),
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
    throw new UserFacingError('Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein.');
  }
  if (password.length < 8) {
    throw new UserFacingError('Das Passwort braucht mindestens 8 Zeichen.');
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
    throw new UserFacingError('Diese E-Mail-Adresse wird bereits verwendet.');
  }
  if (!data.session) {
    throw new UserFacingError(
      'Konto erstellt. Bestätige die E-Mail-Adresse oder deaktiviere die E-Mail-Bestätigung in Supabase.',
    );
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
    throw new UserFacingError('Das Passwort braucht mindestens 8 Zeichen.');
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

/** Updates the display name in the own profile row (initials are derived by a trigger). */
export async function updateDisplayName(uid: string, rawName: string): Promise<void> {
  const name = rawName.trim();
  if (name.length < 2 || name.length > 60) {
    throw new UserFacingError('Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein.');
  }
  const { error } = await supabase.from('profiles').update({ display_name: name }).eq('id', uid);
  if (error) throw error;
}

/**
 * Deletes the account. Email accounts must re-authenticate with the password
 * first (the client-side check the SQL contract asks for); OAuth-only accounts
 * pass null and confirm in the UI.
 */
export async function deleteAccount(
  email: string | null,
  password: string | null,
  avatarPath: string | null = null,
): Promise<void> {
  if (password !== null) {
    if (!email) throw new UserFacingError('Das Passwort ist falsch.');
    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email: normalizeEmail(email),
      password,
    });
    if (reauthError) throw new UserFacingError('Das Passwort ist falsch.');
  }
  await deleteAvatarObject(avatarPath);
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  try {
    await supabase.auth.signOut();
  } catch {
    // The account is gone; a failed local sign-out must not hide that.
  }
}

export async function signOutUser(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/** True when the user can sign in with email + password (not only OAuth). */
export function hasEmailLogin(user: User): boolean {
  if (Array.isArray(user.identities) && user.identities.length > 0) {
    return user.identities.some((identity) => identity.provider === 'email');
  }
  const providers = user.app_metadata?.providers;
  if (Array.isArray(providers)) return providers.includes('email');
  return true;
}
