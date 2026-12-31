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
  PGRST205:
    'Die Datenbank-Tabellen fehlen. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
  '42P01': 'Die Datenbank-Tabellen fehlen. Bitte führe die SQL-Einrichtung in Supabase erneut aus.',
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
]);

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

/** Maps Supabase Auth/PostgREST errors and validation errors to German messages. */
export function errorMessage(error: unknown): string {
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
  return 'Etwas ist schiefgelaufen. Bitte versuche es erneut.';
}
