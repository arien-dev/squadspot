import type { Lang } from './i18n';

/**
 * Error with a message key (e.g. `err.email`) or plain text that is shown to
 * the user as-is. `errorMessage` translates known keys for the active language.
 */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

type Text = { de: string; en: string };

const AUTH_MESSAGES: Record<string, Text> = {
  invalid_credentials: { de: 'E-Mail oder Passwort ist falsch.', en: 'E-mail or password is wrong.' },
  user_already_exists: { de: 'Diese E-Mail-Adresse wird bereits verwendet.', en: 'This e-mail address is already in use.' },
  email_exists: { de: 'Diese E-Mail-Adresse wird bereits verwendet.', en: 'This e-mail address is already in use.' },
  weak_password: {
    de: 'Das Passwort ist zu schwach. Nutze mindestens 8 Zeichen.',
    en: 'The password is too weak. Use at least 8 characters.',
  },
  over_request_rate_limit: { de: 'Zu viele Versuche. Bitte warte einen Moment.', en: 'Too many attempts. Please wait a moment.' },
  over_email_send_rate_limit: { de: 'Zu viele Versuche. Bitte warte einen Moment.', en: 'Too many attempts. Please wait a moment.' },
  email_address_invalid: { de: 'Die E-Mail-Adresse ist ungültig.', en: 'The e-mail address is invalid.' },
  validation_failed: { de: 'Die E-Mail-Adresse ist ungültig.', en: 'The e-mail address is invalid.' },
  email_not_confirmed: { de: 'Bitte bestätige zuerst deine E-Mail-Adresse.', en: 'Please confirm your e-mail address first.' },
  signup_disabled: { de: 'Die Registrierung ist in Supabase nicht aktiviert.', en: 'Sign-up is not enabled in Supabase.' },
  email_provider_disabled: {
    de: 'E-Mail-Anmeldung ist in Supabase nicht aktiviert. Aktiviere sie unter Authentication → Sign In / Providers → Email.',
    en: 'E-mail sign-in is not enabled in Supabase. Enable it under Authentication → Sign In / Providers → Email.',
  },
  provider_disabled: {
    de: 'Google-Anmeldung ist in Supabase nicht aktiviert. Aktiviere sie unter Authentication → Sign In / Providers → Google.',
    en: 'Google sign-in is not enabled in Supabase. Enable it under Authentication → Sign In / Providers → Google.',
  },
  session_not_found: {
    de: 'Der Link ist ungültig oder abgelaufen. Bitte fordere eine neue E-Mail an.',
    en: 'The link is invalid or expired. Please request a new e-mail.',
  },
  session_expired: {
    de: 'Der Link ist ungültig oder abgelaufen. Bitte fordere eine neue E-Mail an.',
    en: 'The link is invalid or expired. Please request a new e-mail.',
  },
  reauthentication_needed: { de: 'Bitte melde dich erneut an.', en: 'Please sign in again.' },
  same_password: { de: 'Das neue Passwort muss sich vom alten unterscheiden.', en: 'The new password must differ from the old one.' },
  user_banned: { de: 'Dieses Konto wurde gesperrt.', en: 'This account has been blocked.' },
};

const CODE_MESSAGES: Record<string, Text> = {
  '42501': {
    de: 'Keine Berechtigung. Prüfe Squad-Mitgliedschaft und Invite-Code.',
    en: 'No permission. Check squad membership and invite code.',
  },
  PGRST301: { de: 'Bitte melde dich erneut an.', en: 'Please sign in again.' },
  PGRST303: { de: 'Bitte melde dich erneut an.', en: 'Please sign in again.' },
  PGRST202: {
    de: 'Die Datenbank-Funktion fehlt. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
    en: 'A database function is missing. Run the SQL setup in Supabase again.',
  },
  PGRST205: {
    de: 'Die Datenbank-Tabellen fehlen. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
    en: 'The database tables are missing. Run the SQL setup in Supabase again.',
  },
  '42P01': {
    de: 'Die Datenbank-Tabellen fehlen. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
    en: 'The database tables are missing. Run the SQL setup in Supabase again.',
  },
  '42883': {
    de: 'Die Datenbank-Funktion fehlt. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
    en: 'A database function is missing. Run the SQL setup in Supabase again.',
  },
};

/** German error messages raised by the SQL RPCs mapped to English. */
const RPC_MESSAGES_EN: Record<string, string> = {
  'Du bist nicht angemeldet.': 'You are not signed in.',
  'Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.': 'The squad name must be between 1 and 60 characters.',
  'Dein Profil konnte nicht geladen werden.': 'Your profile could not be loaded.',
  'Du bist bereits in zu vielen Squads.': 'You are already in too many squads.',
  'Squad konnte nicht erstellt werden.': 'Squad could not be created.',
  'Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).': 'The invite code has exactly 6 characters (A–Z, 0–9).',
  'Kein Squad mit diesem Code gefunden.': 'No squad found with this code.',
  'Dieser Squad ist voll.': 'This squad is full.',
  'Keine Berechtigung für diesen Squad.': 'No permission for this squad.',
  'Ungültige Standortdaten.': 'Invalid location data.',
  'Teilen ist pausiert. Setze das Teilen zuerst in der App fort.':
    'Sharing is paused. Resume sharing in the app first.',
  'Du bist noch in keinem Squad.': 'You are not in a squad yet.',
};

const RPC_MESSAGES = new Set([...Object.keys(RPC_MESSAGES_EN), 'Dein Profil konnte nicht geladen werden.']);

/** App validation and wording keys thrown as UserFacingError. */
const APP_MESSAGES: Record<string, Text> = {
  'err.email': { de: 'Bitte gib eine gültige E-Mail-Adresse ein.', en: 'Please enter a valid e-mail address.' },
  'err.nameLength': {
    de: 'Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein.',
    en: 'The display name must be between 2 and 60 characters.',
  },
  'err.passwordLength': { de: 'Das Passwort braucht mindestens 8 Zeichen.', en: 'The password needs at least 8 characters.' },
  'err.emailUsed': { de: 'Diese E-Mail-Adresse wird bereits verwendet.', en: 'This e-mail address is already in use.' },
  'err.confirmEmail': {
    de: 'Konto erstellt. Bestätige die E-Mail-Adresse oder deaktiviere die E-Mail-Bestätigung in Supabase.',
    en: 'Account created. Confirm the e-mail address or disable e-mail confirmation in Supabase.',
  },
  'err.squadNameLength': {
    de: 'Der Squad-Name muss zwischen 1 und 60 Zeichen lang sein.',
    en: 'The squad name must be between 1 and 60 characters.',
  },
  'err.squadCreate': { de: 'Squad konnte nicht erstellt werden.', en: 'Squad could not be created.' },
  'err.inviteCode': {
    de: 'Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).',
    en: 'The invite code has exactly 6 characters (A–Z, 0–9).',
  },
  'err.squadNotFound': { de: 'Kein Squad mit diesem Code gefunden.', en: 'No squad found with this code.' },
  'err.passwordRequired': { de: 'Bitte gib dein Passwort ein.', en: 'Please enter your password.' },
  'err.wrongPassword': { de: 'Das Passwort ist falsch.', en: 'The password is wrong.' },
  'err.profileLoad': {
    de: 'Dein Profil konnte nicht geladen werden. Bitte melde dich neu an.',
    en: 'Your profile could not be loaded. Please sign in again.',
  },
  'err.geoUnsupported': {
    de: 'Dieser Browser unterstützt keine Standortabfrage.',
    en: 'This browser does not support location access.',
  },
  'err.geoDenied': {
    de: 'Standortzugriff wurde abgelehnt. Erlaube den Zugriff in den Browser-Einstellungen.',
    en: 'Location access was denied. Allow access in your browser settings.',
  },
  'err.geoUnavailable': {
    de: 'Dein Standort ist gerade nicht verfügbar. Versuche es erneut.',
    en: 'Your location is not available right now. Try again.',
  },
  'err.shareOnce': {
    de: 'Standort konnte nicht geteilt werden. Bitte versuche es erneut.',
    en: 'The location could not be shared. Please try again.',
  },
};

function pick(text: Text | undefined, lang: Lang): string | undefined {
  if (!text) return undefined;
  return lang === 'en' ? text.en : text.de;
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
export function errorMessage(error: unknown, lang: Lang = 'de'): string {
  if (error instanceof UserFacingError) {
    const translated = pick(APP_MESSAGES[error.message], lang);
    return translated ?? error.message;
  }
  const fields = fieldsOf(error);

  const auth = pick(AUTH_MESSAGES[fields.code], lang);
  if (fields.code && auth) return auth;
  if (RPC_MESSAGES.has(fields.message)) {
    return lang === 'en' ? (RPC_MESSAGES_EN[fields.message] ?? fields.message) : fields.message;
  }
  const code = pick(CODE_MESSAGES[fields.code], lang);
  if (fields.code && code) return code;
  if (fields.status === 429) {
    return pick({ de: 'Zu viele Versuche. Bitte warte einen Moment.', en: 'Too many attempts. Please wait a moment.' }, lang)!;
  }
  if (fields.status === 401) return pick({ de: 'Bitte melde dich erneut an.', en: 'Please sign in again.' }, lang)!;

  if (fields.lower.includes('invalid login credentials')) {
    return pick(AUTH_MESSAGES.invalid_credentials, lang)!;
  }
  if (
    fields.lower.includes('already registered') ||
    fields.lower.includes('already been registered')
  ) {
    return pick(AUTH_MESSAGES.user_already_exists, lang)!;
  }
  if (fields.lower.includes('email not confirmed')) {
    return pick(AUTH_MESSAGES.email_not_confirmed, lang)!;
  }
  if (
    fields.lower.includes('password should be at least') ||
    fields.lower.includes('password is too weak')
  ) {
    return pick(AUTH_MESSAGES.weak_password, lang)!;
  }
  if (
    fields.lower.includes('auth session missing') ||
    fields.lower.includes('session missing') ||
    fields.lower.includes('invalid refresh token')
  ) {
    return pick(AUTH_MESSAGES.session_not_found, lang)!;
  }
  if (
    fields.lower.includes('permission denied') ||
    fields.lower.includes('row-level security')
  ) {
    return pick(CODE_MESSAGES['42501'], lang)!;
  }
  if (
    fields.lower.includes('invalid api key') ||
    fields.lower.includes('no api key found') ||
    fields.lower.includes('invalid supabase url')
  ) {
    return pick(
      {
        de: 'Die Supabase-Konfiguration ist ungültig. Prüfe VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY.',
        en: 'The Supabase configuration is invalid. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      },
      lang,
    )!;
  }
  if (
    fields.name === 'AuthRetryableFetchError' ||
    fields.lower.includes('failed to fetch') ||
    fields.lower.includes('networkerror') ||
    fields.lower.includes('fetch failed') ||
    fields.lower.includes('load failed')
  ) {
    return pick(
      { de: 'Keine Netzwerkverbindung. Bitte versuche es erneut.', en: 'No network connection. Please try again.' },
      lang,
    )!;
  }
  if (fields.lower.includes('rate limit') || fields.lower.includes('too many requests')) {
    return pick({ de: 'Zu viele Versuche. Bitte warte einen Moment.', en: 'Too many attempts. Please wait a moment.' }, lang)!;
  }
  return pick(
    { de: 'Etwas ist schiefgelaufen. Bitte versuche es erneut.', en: 'Something went wrong. Please try again.' },
    lang,
  )!;
}
