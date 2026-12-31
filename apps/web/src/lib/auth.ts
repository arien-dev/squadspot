import type { User } from 'firebase/auth';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { UserFacingError } from './errors';
import { auth } from './firebase';
import { createProfileOnce } from './firestore';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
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

  const normalizedEmail = normalizeEmail(email);
  let created: User | null = null;
  try {
    const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
    created = credential.user;
    const profileEmail = created.email ?? normalizedEmail;
    await createProfileOnce(created.uid, name, profileEmail);
  } catch (error) {
    if (created) {
      // Do not leave a half-created Auth account without a profile.
      try {
        await deleteUser(created);
      } catch {
        // The account can be removed on the next sign-in attempt.
      }
    }
    throw error;
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, normalizeEmail(email));
  } catch (error) {
    // Do not reveal whether an account exists for this address.
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'auth/user-not-found') return;
    throw error;
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}
