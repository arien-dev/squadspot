/** Error with a message that is shown to the user as-is (German). */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

const MESSAGES: Record<string, string> = {
  'auth/invalid-email': 'Die E-Mail-Adresse ist ungültig.',
  'auth/invalid-credential': 'E-Mail oder Passwort ist falsch.',
  'auth/wrong-password': 'E-Mail oder Passwort ist falsch.',
  'auth/user-not-found': 'E-Mail oder Passwort ist falsch.',
  'auth/email-already-in-use': 'Diese E-Mail-Adresse wird bereits verwendet.',
  'auth/weak-password': 'Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen.',
  'auth/too-many-requests': 'Zu viele Versuche. Bitte warte einen Moment.',
  'auth/network-request-failed': 'Keine Netzwerkverbindung. Bitte versuche es erneut.',
  'auth/user-disabled': 'Dieses Konto wurde gesperrt.',
  'auth/missing-password': 'Bitte gib dein Passwort ein.',
  'auth/requires-recent-login': 'Bitte melde dich erneut an, bevor du diese Aktion ausführst.',
  'auth/operation-not-allowed':
    'E-Mail-Anmeldung ist für dieses Firebase-Projekt nicht aktiviert. Aktiviere sie in der Firebase Console unter Authentication → Sign-in method.',
  'auth/configuration-not-found':
    'Firebase Authentication ist für dieses Projekt noch nicht eingerichtet. Öffne die Firebase Console → Authentication → Erste Schritte und aktiviere E-Mail/Passwort.',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
    'Der Firebase-API-Key in apps/web/.env.local ist ungültig. Prüfe die Web-App-Konfiguration in der Firebase Console.',
  'auth/invalid-api-key':
    'Der Firebase-API-Key in apps/web/.env.local ist ungültig. Prüfe die Web-App-Konfiguration in der Firebase Console.',
  'auth/unauthorized-domain':
    'Diese Domain ist für die Anmeldung nicht erlaubt. Füge sie in Firebase Authentication unter Settings → Authorized domains hinzu.',
  'permission-denied':
    'Keine Berechtigung. Prüfe Squad-Mitgliedschaft, Invite-Code und Firestore-Regeln.',
  unavailable: 'Firestore ist gerade nicht erreichbar. Bitte versuche es erneut.',
  unauthenticated: 'Bitte melde dich erneut an.',
  'not-found': 'Der Eintrag wurde nicht gefunden.',
  'invalid-argument': 'Die Anfrage enthält ungültige Daten.',
  'failed-precondition': 'Die Anfrage kann gerade nicht ausgeführt werden. Bitte versuche es erneut.',
};

function codeOf(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
}

/** Maps Firebase and validation errors to short German messages. */
export function errorMessage(error: unknown): string {
  if (error instanceof UserFacingError) return error.message;
  const code = codeOf(error);
  const mapped = MESSAGES[code];
  if (mapped) return mapped;
  if (code.startsWith('auth/')) {
    return 'Anmeldung fehlgeschlagen. Prüfe die Firebase-Konfiguration und versuche es erneut.';
  }
  return 'Etwas ist schiefgelaufen. Bitte versuche es erneut.';
}
