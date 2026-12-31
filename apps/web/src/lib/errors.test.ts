import { describe, expect, it } from 'vitest';
import { errorMessage, UserFacingError } from './errors';

describe('errorMessage', () => {
  it('maps Firebase auth codes to German messages', () => {
    expect(errorMessage({ code: 'auth/invalid-credential' })).toBe('E-Mail oder Passwort ist falsch.');
    expect(errorMessage({ code: 'auth/email-already-in-use' })).toBe(
      'Diese E-Mail-Adresse wird bereits verwendet.',
    );
    expect(errorMessage({ code: 'auth/operation-not-allowed' })).toContain('nicht aktiviert');
    expect(errorMessage({ code: 'auth/some-unknown-code' })).toContain('Anmeldung fehlgeschlagen');
  });

  it('maps Firestore codes to German messages', () => {
    expect(errorMessage({ code: 'permission-denied' })).toContain('Keine Berechtigung');
    expect(errorMessage({ code: 'unavailable' })).toContain('nicht erreichbar');
    expect(errorMessage({ code: 'unauthenticated' })).toBe('Bitte melde dich erneut an.');
  });

  it('keeps user-facing validation errors and hides unknown errors', () => {
    expect(errorMessage(new UserFacingError('Eigener Text'))).toBe('Eigener Text');
    expect(errorMessage(new Error('boom'))).toBe(
      'Etwas ist schiefgelaufen. Bitte versuche es erneut.',
    );
    expect(errorMessage(null)).toBe('Etwas ist schiefgelaufen. Bitte versuche es erneut.');
  });
});
