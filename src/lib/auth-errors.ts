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
  EMAIL_NOT_VERIFIED: "EMAIL_NOT_VERIFIED",
  INVALID_TOKEN: "INVALID_TOKEN",
  TOKEN_EXPIRED: "TOKEN_EXPIRED",
  ACCOUNT_NOT_LINKED: "ACCOUNT_NOT_LINKED",
  PASSWORD_TOO_SHORT: "PASSWORD_TOO_SHORT",
  PASSWORD_TOO_LONG: "PASSWORD_TOO_LONG",
  INVALID_EMAIL: "INVALID_EMAIL",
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
  sendFailed: "We couldn't send that email. Wait a moment, then try again.",
  verifyFirstGoogle: "Verify your email first, then sign in with Google.",
  verifyLinkInvalid: "This verification link is invalid or has expired. Sign in to get a new one.",
  resetLinkInvalid: "This reset link is invalid or has expired. Links last 1 hour.",
  googleFailed: "Google sign-in didn't work. Try again, or use your email and password.",
  resent: "Another link is on its way.",
  passwordUpdated: "Password updated. Sign in with your new password.",
  emailVerified: "Your email is verified. Sign in to continue.",
  invalidEmail: "Enter a valid email address.",
  emailRequired: "Enter your email address.",
  passwordRequired: "Enter your password.",
  nameRequired: "Enter your name.",
  passwordTooShort: "Use at least 8 characters.",
  passwordTooLong: "That password is too long.",
  resetFailed: "Something went wrong. Try again.",
  requestFailed: "We couldn't reach the server. Check your connection and try again.",
} as const;

/** Unverified email sign-in copy (D-13): names the address and the 24-hour link lifetime. */
export function unverifiedMessage(email: string): string {
  return `Verify your email to sign in. We just sent a new link to ${email}. It expires in 24 hours.`;
}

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
    // Better Auth's native requireLocalEmailVerified refusal (D-17/D-26)
    // arrives as `?error=account_not_linked`.
    case AUTH_ERROR_CODES.ACCOUNT_NOT_LINKED:
      return AUTH_COPY.verifyFirstGoogle;
    // Only reachable on /login via /verify/complete (D-24).
    case AUTH_ERROR_CODES.INVALID_TOKEN:
    case AUTH_ERROR_CODES.TOKEN_EXPIRED:
      return AUTH_COPY.verifyLinkInvalid;
    // EMAIL_NOT_VERIFIED is deliberately NOT mapped: in a URL it is Google's
    // provider-unverified code. The email sign-in branch on /login uses
    // unverifiedMessage(email) directly.
    default:
      return fallback;
  }
}

/**
 * /login mapper: any unmapped code (access_denied, state_mismatch, ...) falls
 * back to googleFailed instead of the invite-only copy (Phase 44 WR-06, D-21).
 */
export function getLoginErrorMessage(code: string | null | undefined): string {
  return getAuthErrorMessage(code, AUTH_COPY.googleFailed);
}
