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

const INVITE_ONLY = "This site is for the Hudson family. Ask Richard for an invite.";

export const AUTH_COPY = {
  inviteOnly: INVITE_ONLY,
  inviteUsed: `This invite has already been used. ${INVITE_ONLY}`,
  inviteExpired: `This invite has expired. ${INVITE_ONLY}`,
  wrongEmail: "This invite is for a different email address.",
  banned: "Your access to the family dashboard has been removed.",
} as const;

/**
 * Map an auth error code (from `?error=` or `result.error.code`) to branded copy.
 * Never returns the raw code; unknown codes get `fallback` (generic invite-only).
 */
export function getAuthErrorMessage(
  code: string | null | undefined,
  fallback: string = AUTH_COPY.inviteOnly,
): string {
  switch ((code ?? "").trim().toUpperCase()) {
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
