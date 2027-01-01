import type { Lang } from './i18n';

/** Error with a message that is shown to the user as-is (German). */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-Mail oder Passwort ist falsch.',
  user_already_exists: 'Diese E-Mail-Adresse wird bereits verwendet.',
  email_exists: 'Diese E-Mail-Adresse wird bereits verwendet.',
  weak_password: 'Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen.',
  over_request_rate_limit: 'Zu viele Versuche. Bitte warte einen Moment.',
  over_email_send_rate_limit: 'Zu viele Versuche. Bitte warte einen Moment.',
  email_address_invalid: 'Die E-Mail-Adresse ist ungültig.',
  validation_failed: 'Die E-Mail-Adresse ist ungültig.',
  email_not_confirmed: 'Bitte bestätige zuerst deine E-Mail-Adresse.',
  signup_disabled: 'Die Registrierung ist in Supabase nicht aktiviert.',
  email_provider_disabled:
    'E-Mail-Anmeldung ist in Supabase nicht aktiviert. Aktiviere sie unter Authentication → Sign In / Providers → Email.',
  session_not_found:
    'Der Link ist ungültig oder abgelaufen. Bitte fordere eine neue E-Mail an.',
  session_expired: 'Der Link ist ungültig oder abgelaufen. Bitte fordere eine neue E-Mail an.',
  reauthentication_needed: 'Bitte melde dich erneut an.',
  same_password: 'Das neue Passwort muss sich vom alten unterscheiden.',
  user_banned: 'Dieses Konto wurde gesperrt.',
};

const CODE_MESSAGES: Record<string, string> = {
  '42501': 'Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code.',
  PGRST301: 'Bitte melde dich erneut an.',
  PGRST303: 'Bitte melde dich erneut an.',
  PGRST202:
    'Die Datenbank-Funktion fehlt. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
  PGRST204:
    'Die Datenbank-Einrichtung für Profilbilder fehlt. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
  PGRST205:
    'Die Datenbank-Tabellen fehlen. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
  '42P01': 'Die Datenbank-Tabellen fehlen. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
  '42703':
    'Die Datenbank-Einrichtung für Profilbilder fehlt. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
  '42883': 'Die Datenbank-Funktion fehlt. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
};

/** German error messages raised by the SQL RPCs; shown unchanged. */
const RPC_MESSAGES = new Set([
  'Du bist nicht angemeldet.',
  'Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.',
  'Dein Profil konnte nicht geladen werden.',
  'Du bist bereits in zu vielen Squads.',
  'Squad konnte nicht erstellt werden.',
  'Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).',
  'Kein Squad mit diesem Code gefunden.',
  'Dieser Squad ist voll.',
  'Keine Berechtigung für diesen Squad.',
  'Ungültige Standortdaten.',
  'Ungültiger Avatar-Pfad.',
]);

const GENERIC_DE = 'Etwas ist schiefgelaufen. Bitte versuche es erneut.';
const GENERIC_EN = 'Something went wrong. Please try again.';

/** English versions of every German message the app can show. */
const EN_MESSAGES: Record<string, string> = {
  'E-Mail oder Passwort ist falsch.': 'Email or password is wrong.',
  'Diese E-Mail-Adresse wird bereits verwendet.': 'This email address is already in use.',
  'Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen.':
    'The password is too weak. Use at least 8 characters.',
  'Zu viele Versuche. Bitte warte einen Moment.': 'Too many attempts. Please wait a moment.',
  'Die E-Mail-Adresse ist ungültig.': 'The email address is not valid.',
  'Bitte bestätige zuerst deine E-Mail-Adresse.': 'Please confirm your email address first.',
  'Die Registrierung ist in Supabase nicht aktiviert.': 'Sign-up is not enabled in Supabase.',
  'E-Mail-Anmeldung ist in Supabase nicht aktiviert. Aktiviere sie unter Authentication → Sign In / Providers → Email.':
    'Email sign-in is not enabled in Supabase. Enable it under Authentication → Sign In / Providers → Email.',
  'Der Link ist ungültig oder abgelaufen. Bitte fordere eine neue E-Mail an.':
    'The link is invalid or expired. Please request a new email.',
  'Der Link ist ungültig oder abgelaufen. Fordere auf der Anmeldeseite eine neue E-Mail an.':
    'The link is invalid or expired. Request a new email on the sign-in page.',
  'Bitte melde dich erneut an.': 'Please sign in again.',
  'Das neue Passwort muss sich vom alten unterscheiden.':
    'The new password must differ from the old one.',
  'Dieses Konto wurde gesperrt.': 'This account has been blocked.',
  'Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code.':
    'No permission. Check squad membership and invite code.',
  'Die Datenbank-Funktion fehlt. Bitte führe die SQL-Einrichtung in Supabase erneut aus.':
    'The database function is missing. Run the SQL setup in Supabase again.',
  'Die Datenbank-Tabellen fehlen. Bitte führe die SQL-Einrichtung in Supabase erneut aus.':
    'The database tables are missing. Run the SQL setup in Supabase again.',
  'Du bist nicht angemeldet.': 'You are not signed in.',
  'Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.':
    'The squad name must be between 1 and 60 characters long.',
  'Dein Profil konnte nicht geladen werden.': 'Your profile could not be loaded.',
  'Du bist bereits in zu vielen Squads.': 'You are already in too many squads.',
  'Squad konnte nicht erstellt werden.': 'The squad could not be created.',
  'Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).':
    'The invite code has exactly 6 characters (A–Z, 0–9).',
  'Kein Squad mit diesem Code gefunden.': 'No squad found with this code.',
  'Dieser Squad ist voll.': 'This squad is full.',
  'Keine Berechtigung für diesen Squad.': 'No permission for this squad.',
  'Ungültige Standortdaten.': 'Invalid location data.',
  'Ungültiger Avatar-Pfad.': 'Invalid avatar path.',
  'Die Datenbank-Einrichtung für Profilbilder fehlt. Bitte führe die SQL-Einrichtung in Supabase erneut aus.':
    'The database setup for profile pictures is missing. Run the SQL setup in Supabase again.',
  'Bitte wähle eine Bilddatei aus.': 'Please choose an image file.',
  'Das Bild ist zu groß. Bitte wähle ein Foto unter 25 MB.':
    'The image is too large. Please choose a photo under 25 MB.',
  'Das Bild konnte nicht gelesen werden. Bitte wähle ein Foto (JPG, PNG oder WebP).':
    'The image could not be read. Please choose a photo (JPG, PNG or WebP).',
  'Der Bilderspeicher ist noch nicht eingerichtet. Bitte führe die SQL-Einrichtung in Supabase erneut aus.':
    'Image storage is not set up yet. Run the SQL setup in Supabase again.',
  'Das Bild ist zu groß.': 'The image is too large.',
  'Dieses Bildformat wird nicht unterstützt.': 'This image format is not supported.',
  'Keine Berechtigung für das Hochladen des Profilbilds. Bitte melde dich erneut an.':
    'No permission to upload the profile picture. Please sign in again.',
  'Das Passwort ist falsch.': 'The password is wrong.',
  'Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein.':
    'The display name must be between 2 and 60 characters long.',
  'Das Passwort braucht mindestens 8 Zeichen.': 'The password needs at least 8 characters.',
  'Konto erstellt. Bestätige die E-Mail-Adresse oder deaktiviere die E-Mail-Bestätigung in Supabase.':
    'Account created. Confirm the email address or turn off email confirmation in Supabase.',
  'Keine Netzwerkverbindung. Bitte versuche es erneut.':
    'No network connection. Please try again.',
  'Die Supabase-Konfiguration ist ungültig. Prüfe VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY.':
    'The Supabase configuration is invalid. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
  'Dein Profil konnte nicht geladen werden. Bitte melde dich neu an.':
    'Your profile could not be loaded. Please sign in again.',
  [GENERIC_DE]: GENERIC_EN,
};

/** Translates a known German app message to English; other text stays as-is. */
export function localizeMessage(message: string, lang: Lang): string {
  if (lang === 'de') return message;
  return EN_MESSAGES[message] ?? message;
}

function fieldsOf(error: unknown): {
  code: string;
  message: string;
  status: number;
  name: string;
  lower: string;
} {
  if (!error || typeof error !== 'object') {
    return { code: '', message: '', status: 0, name: '', lower: '' };
  }
  const raw = error as Record<string, unknown>;
  const code = typeof raw.code === 'string' ? raw.code : '';
  const message = typeof raw.message === 'string' ? raw.message : '';
  const status = typeof raw.status === 'number' ? raw.status : 0;
  const name = typeof raw.name === 'string' ? raw.name : '';
  return { code, message, status, name, lower: message.toLowerCase() };
}

function germanErrorMessage(error: unknown): string {
  if (error instanceof UserFacingError) return error.message;
  const fields = fieldsOf(error);

  if (fields.code && AUTH_MESSAGES[fields.code]) return AUTH_MESSAGES[fields.code];
  if (RPC_MESSAGES.has(fields.message)) return fields.message;
  if (fields.code && CODE_MESSAGES[fields.code]) return CODE_MESSAGES[fields.code];
  if (fields.status === 429) return 'Zu viele Versuche. Bitte warte einen Moment.';
  if (fields.status === 401) return 'Bitte melde dich erneut an.';

  if (fields.lower.includes('invalid login credentials')) {
    return 'E-Mail oder Passwort ist falsch.';
  }
  if (
    fields.lower.includes('already registered') ||
    fields.lower.includes('already been registered')
  ) {
    return 'Diese E-Mail-Adresse wird bereits verwendet.';
  }
  if (fields.lower.includes('email not confirmed')) {
    return 'Bitte bestätige zuerst deine E-Mail-Adresse.';
  }
  if (
    fields.lower.includes('password should be at least') ||
    fields.lower.includes('password is too weak')
  ) {
    return 'Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen.';
  }
  if (
    fields.lower.includes('auth session missing') ||
    fields.lower.includes('session missing') ||
    fields.lower.includes('invalid refresh token')
  ) {
    return 'Der Link ist ungültig oder abgelaufen. Bitte fordere eine neue E-Mail an.';
  }
  if (
    fields.lower.includes('permission denied') ||
    fields.lower.includes('row-level security')
  ) {
    return 'Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code.';
  }
  if (
    fields.lower.includes('invalid api key') ||
    fields.lower.includes('no api key found') ||
    fields.lower.includes('invalid supabase url')
  ) {
    return 'Die Supabase-Konfiguration ist ungültig. Prüfe VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY.';
  }
  if (
    fields.name === 'AuthRetryableFetchError' ||
    fields.lower.includes('failed to fetch') ||
    fields.lower.includes('networkerror') ||
    fields.lower.includes('fetch failed') ||
    fields.lower.includes('load failed')
  ) {
    return 'Keine Netzwerkverbindung. Bitte versuche es erneut.';
  }
  if (fields.lower.includes('rate limit') || fields.lower.includes('too many requests')) {
    return 'Zu viele Versuche. Bitte warte einen Moment.';
  }
  return GENERIC_DE;
}

/**
 * Maps Supabase Auth/PostgREST errors and validation errors to user messages.
 * German by default; pass 'en' for English.
 */
export function errorMessage(error: unknown, lang: Lang = 'de'): string {
  const german = germanErrorMessage(error);
  if (lang === 'de') return german;
  return EN_MESSAGES[german] ?? GENERIC_EN;
}
