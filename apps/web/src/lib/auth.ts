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

export async function signOutUser(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
