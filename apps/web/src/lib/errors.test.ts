import { describe, expect, it } from 'vitest';
import { errorMessage, UserFacingError } from './errors';

describe('errorMessage', () => {
  it('maps Supabase auth error codes to German messages', () => {
    expect(errorMessage({ code: 'invalid_credentials', status: 400 })).toBe(
      'E-Mail oder Passwort ist falsch.',
    );
    expect(errorMessage({ code: 'user_already_exists' })).toBe(
      'Diese E-Mail-Adresse wird bereits verwendet.',
    );
    expect(errorMessage({ code: 'weak_password' })).toContain('zu schwach');
    expect(errorMessage({ code: 'email_not_confirmed' })).toContain('bestätige');
    expect(errorMessage({ code: 'over_request_rate_limit' })).toContain('Zu viele Versuche');
    expect(errorMessage({ code: 'session_not_found' })).toContain('Link ist ungültig');
  });

  it('passes German RPC messages through and maps PostgREST codes', () => {
    expect(errorMessage({ code: 'P0001', message: 'Dieser Squad ist voll.' })).toBe(
      'Dieser Squad ist voll.',
    );
    expect(errorMessage({ message: 'Kein Squad mit diesem Code gefunden.' })).toBe(
      'Kein Squad mit diesem Code gefunden.',
    );
    expect(errorMessage({ code: '42501', message: 'permission denied for table squads' })).toContain(
      'Keine Berechtigung',
    );
    expect(errorMessage({ code: 'PGRST301', message: 'JWT expired' })).toBe(
      'Bitte melde dich erneut an.',
    );
    expect(errorMessage({ status: 429, message: 'rate limit' })).toBe(
      'Zu viele Versuche. Bitte warte einen Moment.',
    );
  });

  it('maps network failures and hides unknown errors', () => {
    expect(errorMessage({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toContain(
      'Keine Netzwerkverbindung',
    );
    expect(errorMessage(new TypeError('Failed to fetch'))).toContain('Keine Netzwerkverbindung');
    expect(errorMessage(new UserFacingError('Eigener Text'))).toBe('Eigener Text');
    expect(errorMessage(new Error('boom'))).toBe(
      'Etwas ist schiefgelaufen. Bitte versuche es erneut.',
    );
    expect(errorMessage(null)).toBe('Etwas ist schiefgelaufen. Bitte versuche es erneut.');
  });
});
