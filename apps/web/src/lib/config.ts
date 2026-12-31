import type { FirebaseOptions } from 'firebase/app';

/** Default Firebase project for SquadSpot. Override with VITE_FIREBASE_PROJECT_ID. */
export const DEFAULT_PROJECT_ID = 'squadspot-67';

function read(value: string | undefined): string {
  return (value ?? '').trim();
}

function isPlaceholder(value: string): boolean {
  return value.length === 0 || value.startsWith('REPLACE_');
}

const env = import.meta.env;
const projectId = read(env.VITE_FIREBASE_PROJECT_ID) || DEFAULT_PROJECT_ID;
const apiKey = read(env.VITE_FIREBASE_API_KEY);
const appId = read(env.VITE_FIREBASE_APP_ID);
const authDomain = read(env.VITE_FIREBASE_AUTH_DOMAIN) || `${projectId}.firebaseapp.com`;
const messagingSenderId = read(env.VITE_FIREBASE_MESSAGING_SENDER_ID);
const storageBucket = read(env.VITE_FIREBASE_STORAGE_BUCKET);

export const firebaseConfig: FirebaseOptions = {
  apiKey: isPlaceholder(apiKey) ? 'REPLACE_WITH_WEB_API_KEY' : apiKey,
  authDomain,
  projectId,
  appId: isPlaceholder(appId) ? 'REPLACE_WITH_WEB_APP_ID' : appId,
  ...(messagingSenderId ? { messagingSenderId } : {}),
  ...(storageBucket ? { storageBucket } : {}),
};

/** True when apiKey and appId are present and not placeholders. */
export const isFirebaseConfigured = !isPlaceholder(apiKey) && !isPlaceholder(appId);
