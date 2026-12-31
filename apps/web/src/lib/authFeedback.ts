// Registration turns the Firebase user into a signed-in state before the
// profile document is written. If the profile write then fails, the auth
// account is removed and the login view mounts again. This small bridge keeps
// the error message so the user sees why registration failed.
let pendingAuthError: string | null = null;

export function rememberAuthError(message: string | null): void {
  pendingAuthError = message;
}

export function takeAuthError(): string | null {
  const value = pendingAuthError;
  pendingAuthError = null;
  return value;
}
