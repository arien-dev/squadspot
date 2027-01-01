import type { Language } from './i18n';

/** Error with a message that is shown to the user as-is (German source text). */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

type Pair = [de: string, en: string];

function pick(pair: Pair, lang: Language): string {
  return lang === 'en' ? pair[1] : pair[0];
}

const AUTH_MESSAGES: Record<string, Pair> = {
  invalid_credentials: ['E-Mail oder Passwort ist falsch.', 'Email or password is wrong.'],
  user_already_exists: [
    'Diese E-Mail-Adresse wird bereits verwendet.',
    'This email address is already in use.',
  ],
  email_exists: [
    'Diese E-Mail-Adresse wird bereits verwendet.',
    'This email address is already in use.',
  ],
  weak_password: [
    'Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen.',
    'The password is too weak. Use at least 8 characters.',
  ],
  over_request_rate_limit: [
    'Zu viele Versuche. Bitte warte einen Moment.',
    'Too many attempts. Please wait a moment.',
  ],
  over_email_send_rate_limit: [
    'Zu viele Versuche. Bitte warte einen Moment.',
    'Too many attempts. Please wait a moment.',
  ],
  email_address_invalid: ['Die E-Mail-Adresse ist ungültig.', 'The email address is invalid.'],
  validation_failed: ['Die E-Mail-Adresse ist ungültig.', 'The email address is invalid.'],
  email_not_confirmed: [
    'Bitte bestätige zuerst deine E-Mail-Adresse.',
    'Please confirm your email address first.',
  ],
  signup_disabled: [
    'Die Registrierung ist in Supabase nicht aktiviert.',
    'Sign-up is not enabled in Supabase.',
  ],
  email_provider_disabled: [
    'E-Mail-Anmeldung ist in Supabase nicht aktiviert. Aktiviere sie unter Authentication → Sign In / Providers → Email.',
    'Email sign-in is not enabled in Supabase. Enable it under Authentication → Sign In / Providers → Email.',
  ],
  provider_disabled: [
    'Google-Anmeldung ist in Supabase nicht aktiviert. Aktiviere sie unter Authentication → Sign In / Providers → Google.',
    'Google sign-in is not enabled in Supabase. Enable it under Authentication → Sign In / Providers → Google.',
  ],
  oauth_provider_not_supported: [
    'Google-Anmeldung ist in Supabase nicht aktiviert. Aktiviere sie unter Authentication → Sign In / Providers → Google.',
    'Google sign-in is not enabled in Supabase. Enable it under Authentication → Sign In / Providers → Google.',
  ],
  session_not_found: [
    'Der Link ist ungültig oder abgelaufen. Bitte fordere eine neue E-Mail an.',
    'The link is invalid or expired. Please request a new email.',
  ],
  session_expired: [
    'Der Link ist ungültig oder abgelaufen. Bitte fordere eine neue E-Mail an.',
    'The link is invalid or expired. Please request a new email.',
  ],
  reauthentication_needed: ['Bitte melde dich erneut an.', 'Please sign in again.'],
  same_password: [
    'Das neue Passwort muss sich vom alten unterscheiden.',
    'The new password must be different from the old one.',
  ],
  user_banned: ['Dieses Konto wurde gesperrt.', 'This account has been blocked.'],
};

const CODE_MESSAGES: Record<string, Pair> = {
  '42501': [
    'Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code.',
    'No permission. Check squad membership and invite code.',
  ],
  PGRST301: ['Bitte melde dich erneut an.', 'Please sign in again.'],
  PGRST303: ['Bitte melde dich erneut an.', 'Please sign in again.'],
  PGRST202: [
    'Die Datenbank-Funktion fehlt. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
    'The database function is missing. Please run the SQL setup in Supabase again.',
  ],
  PGRST205: [
    'Die Datenbank-Tabellen fehlen. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
    'The database tables are missing. Please run the SQL setup in Supabase again.',
  ],
  '42P01': [
    'Die Datenbank-Tabellen fehlen. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
    'The database tables are missing. Please run the SQL setup in Supabase again.',
  ],
  '42883': [
    'Die Datenbank-Funktion fehlt. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
    'The database function is missing. Please run the SQL setup in Supabase again.',
  ],
};

/** German messages that can arrive from RPCs, RPC wrappers or local validation. */
const GERMAN_TO_ENGLISH: Record<string, string> = {
  'Du bist nicht angemeldet.': 'You are not signed in.',
  'Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.':
    'The squad name must be between 1 and 60 characters long.',
  'Dein Profil konnte nicht geladen werden.': 'Your profile could not be loaded.',
  'Dein Profil konnte nicht geladen werden. Bitte melde dich neu an.':
    'Your profile could not be loaded. Please sign in again.',
  'Du bist bereits in zu vielen Squads.': 'You are already in too many squads.',
  'Squad konnte nicht erstellt werden.': 'The squad could not be created.',
  'Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).':
    'The invite code is exactly 6 characters long (A–Z, 0–9).',
  'Kein Squad mit diesem Code gefunden.': 'No squad found with this code.',
  'Dieser Squad ist voll.': 'This squad is full.',
  'Keine Berechtigung für diesen Squad.': 'No permission for this squad.',
  'Ungültige Standortdaten.': 'Invalid location data.',
  'Du bist in keinem Squad.': 'You are not in a squad.',
  'Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein.':
    'The display name must be between 2 and 60 characters long.',
  'Der Anzeigename braucht mindestens 2 Zeichen.':
    'The display name needs at least 2 characters.',
  'Das Passwort braucht mindestens 8 Zeichen.': 'The password needs at least 8 characters.',
  'Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen.':
    'The password is too weak. Use at least 8 characters.',
  'Diese E-Mail-Adresse wird bereits verwendet.': 'This email address is already in use.',
  'Konto erstellt. Bestätige die E-Mail-Adresse oder deaktiviere die E-Mail-Bestätigung in Supabase.':
    'Account created. Confirm the email address or turn off email confirmation in Supabase.',
  'Bitte gib dein Passwort ein.': 'Please enter your password.',
  'Das Passwort ist falsch.': 'The password is wrong.',
  'Das Konto hat keine E-Mail-Adresse.': 'The account has no email address.',
  'Der Link ist ungültig oder abgelaufen. Bitte fordere eine neue E-Mail an.':
    'The link is invalid or expired. Please request a new email.',
  'Der Link ist ungültig oder abgelaufen. Fordere auf der Anmeldeseite eine neue E-Mail an.':
    'The link is invalid or expired. Request a new email on the sign-in page.',
  'E-Mail oder Passwort ist falsch.': 'Email or password is wrong.',
  'Bitte melde dich erneut an.': 'Please sign in again.',
  'Zu viele Versuche. Bitte warte einen Moment.': 'Too many attempts. Please wait a moment.',
  'Keine Netzwerkverbindung. Bitte versuche es erneut.':
    'No network connection. Please try again.',
  'Etwas ist schiefgelaufen. Bitte versuche es erneut.':
    'Something went wrong. Please try again.',
};

const FALLBACK: Pair = [
  'Etwas ist schiefgelaufen. Bitte versuche es erneut.',
  'Something went wrong. Please try again.',
];

/** Translates known German error/status texts to the given language. */
export function localizeErrorText(text: string, lang: Language): string {
  if (lang === 'de') return text;
  return GERMAN_TO_ENGLISH[text] ?? text;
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

/** Maps Supabase Auth/PostgREST errors and validation errors to user messages. */
export function errorMessage(error: unknown, lang: Language = 'de'): string {
  if (error instanceof UserFacingError) {
    return lang === 'en' ? localizeErrorText(error.message, lang) : error.message;
  }
  const fields = fieldsOf(error);

  if (fields.code && AUTH_MESSAGES[fields.code]) {
    return pick(AUTH_MESSAGES[fields.code], lang);
  }
  if (fields.message && GERMAN_TO_ENGLISH[fields.message]) {
    return lang === 'en' ? GERMAN_TO_ENGLISH[fields.message] : fields.message;
  }
  if (fields.code && CODE_MESSAGES[fields.code]) return pick(CODE_MESSAGES[fields.code], lang);
  if (fields.status === 429) {
    return pick(['Zu viele Versuche. Bitte warte einen Moment.', 'Too many attempts. Please wait a moment.'], lang);
  }
  if (fields.status === 401) return pick(['Bitte melde dich erneut an.', 'Please sign in again.'], lang);

  if (fields.lower.includes('invalid login credentials')) {
    return pick(['E-Mail oder Passwort ist falsch.', 'Email or password is wrong.'], lang);
  }
  if (
    fields.lower.includes('already registered') ||
    fields.lower.includes('already been registered')
  ) {
    return pick(
      ['Diese E-Mail-Adresse wird bereits verwendet.', 'This email address is already in use.'],
      lang,
    );
  }
  if (fields.lower.includes('email not confirmed')) {
    return pick(
      ['Bitte bestätige zuerst deine E-Mail-Adresse.', 'Please confirm your email address first.'],
      lang,
    );
  }
  if (
    fields.lower.includes('password should be at least') ||
    fields.lower.includes('password is too weak')
  ) {
    return pick(
      [
        'Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen.',
        'The password is too weak. Use at least 8 characters.',
      ],
      lang,
    );
  }
  if (
    fields.lower.includes('auth session missing') ||
    fields.lower.includes('session missing') ||
    fields.lower.includes('invalid refresh token')
  ) {
    return pick(
      [
        'Der Link ist ungültig oder abgelaufen. Bitte fordere eine neue E-Mail an.',
        'The link is invalid or expired. Please request a new email.',
      ],
      lang,
    );
  }
  if (
    fields.lower.includes('permission denied') ||
    fields.lower.includes('row-level security')
  ) {
    return pick(
      [
        'Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code.',
        'No permission. Check squad membership and invite code.',
      ],
      lang,
    );
  }
  if (
    fields.lower.includes('invalid api key') ||
    fields.lower.includes('no api key found') ||
    fields.lower.includes('invalid supabase url')
  ) {
    return pick(
      [
        'Die Supabase-Konfiguration ist ungültig. Prüfe VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY.',
        'The Supabase configuration is invalid. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      ],
      lang,
    );
  }
  if (
    fields.name === 'AuthRetryableFetchError' ||
    fields.lower.includes('failed to fetch') ||
    fields.lower.includes('networkerror') ||
    fields.lower.includes('fetch failed') ||
    fields.lower.includes('load failed')
  ) {
    return pick(
      ['Keine Netzwerkverbindung. Bitte versuche es erneut.', 'No network connection. Please try again.'],
      lang,
    );
  }
  if (fields.lower.includes('rate limit') || fields.lower.includes('too many requests')) {
    return pick(['Zu viele Versuche. Bitte warte einen Moment.', 'Too many attempts. Please wait a moment.'], lang);
  }
  return pick(FALLBACK, lang);
}
