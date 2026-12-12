// Pure module (no imports): shared by server hooks and client auth pages.
// Codes are space-free so Better Auth 1.6.12 (message, spaces -> underscores)
// and 1.7.29 (body.code) both surface the identical `?error=CODE` token.

export const AUTH_ERROR_CODES = {
  INVITE_REQUIRED: "INVITE_REQUIRED",
  INVITE_USED: "INVITE_USED",
  INVITE_EXPIRED: "INVITE_EXPIRED",
  INVITE_EMAIL_MISMATCH: "INVITE_EMAIL_MISMATCH",
  ADMIN_ENDPOINTS_DISABLED: "ADMIN_ENDPOINTS_DISABLED",
  BANNED_USER: "BANNED_USER",
} as const;

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[keyof typeof AUTH_ERROR_CODES];

/**
 * Invite refusals: the invite can no longer be used, so /signup swaps the form
 * for the refusal view (alert plus Sign in link, UI-SPEC "Used / expired").
 */
export const INVITE_REFUSAL_CODES: ReadonlySet<string> = new Set<string>([
  AUTH_ERROR_CODES.INVITE_REQUIRED,
  AUTH_ERROR_CODES.INVITE_USED,
  AUTH_ERROR_CODES.INVITE_EXPIRED,
]);

/**
 * Codes /signup renders as a branded alert. Any other code (Google's
 * `access_denied`, Better Auth's `state_mismatch`, ...) is an ordinary sign-up
 * failure, never the invite-only refusal: the visitor already holds an invite.
 */
export const SIGNUP_ALERT_CODES: ReadonlySet<string> = new Set<string>([
  ...INVITE_REFUSAL_CODES,
  AUTH_ERROR_CODES.INVITE_EMAIL_MISMATCH,
  AUTH_ERROR_CODES.BANNED_USER,
]);

/** Normalize a `?error=` / `error.code` value for lookups (trimmed, upper-case). */
export function normalizeAuthErrorCode(code: string | null | undefined): string {
  return (code ?? "").trim().toUpperCase();
}

const INVITE_ONLY = "This site is for the Hudson family. Ask Richard for an invite.";

export const AUTH_COPY = {
  inviteOnly: INVITE_ONLY,
  inviteUsed: `This invite has already been used. ${INVITE_ONLY}`,
  inviteExpired: `This invite has expired. ${INVITE_ONLY}`,
  wrongEmail: "This invite is for a different email address.",
  banned: "Your access to the family dashboard has been removed.",
  rateLimited: "Too many attempts. Wait a moment, then try again.",
} as const;

/** Better Auth rate limit (AUTHZ-08): detected by HTTP status, never by message text. */
export function isRateLimitedError(error: { status?: number } | null | undefined): boolean {
  return error?.status === 429;
}

/**
 * Map an auth error code (from `?error=` or `result.error.code`) to branded copy.
 * Never returns the raw code; unknown codes get `fallback` (generic invite-only).
 */
export function getAuthErrorMessage(
  code: string | null | undefined,
  fallback: string = AUTH_COPY.inviteOnly,
): string {
  switch (normalizeAuthErrorCode(code)) {
    case AUTH_ERROR_CODES.INVITE_REQUIRED:
      return AUTH_COPY.inviteOnly;
    case AUTH_ERROR_CODES.INVITE_USED:
      return AUTH_COPY.inviteUsed;
    case AUTH_ERROR_CODES.INVITE_EXPIRED:
      return AUTH_COPY.inviteExpired;
    case AUTH_ERROR_CODES.INVITE_EMAIL_MISMATCH:
      return AUTH_COPY.wrongEmail;
    case AUTH_ERROR_CODES.BANNED_USER:
      return AUTH_COPY.banned;
    default:
      return fallback;
  }
}
