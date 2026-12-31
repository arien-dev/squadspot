// Registration turns the Supabase user into a signed-in state right away. If
// registration then fails (for example because the e-mail is already used or
// e-mail confirmation is still enabled), the login view mounts again. This
// small bridge keeps the error message so the user sees why it failed.
let pendingAuthError: string | null = null;

export function rememberAuthError(message: string | null): void {
  pendingAuthError = message;
}

export function takeAuthError(): string | null {
  const value = pendingAuthError;
  pendingAuthError = null;
  return value;
}
