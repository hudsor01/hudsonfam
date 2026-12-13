import { describe, it, expect } from 'vitest';
import {
  AUTH_ERROR_CODES,
  AUTH_COPY,
  INVITE_REFUSAL_CODES,
  SIGNUP_ALERT_CODES,
  getAuthErrorMessage,
  getLoginErrorMessage,
  unverifiedMessage,
  isRateLimitedError,
  normalizeAuthErrorCode,
} from '@/lib/auth-errors';

const GENERIC = 'This site is for the Hudson family. Ask Richard for an invite.';

describe('getAuthErrorMessage', () => {
  it('maps INVITE_REQUIRED to the generic invite-only copy', () => {
    expect(getAuthErrorMessage('INVITE_REQUIRED')).toBe(GENERIC);
  });

  it('maps INVITE_USED to used copy + generic line', () => {
    expect(getAuthErrorMessage('INVITE_USED')).toBe(
      'This invite has already been used. This site is for the Hudson family. Ask Richard for an invite.',
    );
  });

  it('maps INVITE_EXPIRED to expired copy + generic line', () => {
    expect(getAuthErrorMessage('INVITE_EXPIRED')).toBe(
      'This invite has expired. This site is for the Hudson family. Ask Richard for an invite.',
    );
  });

  it('maps INVITE_EMAIL_MISMATCH to wrong-email copy', () => {
    expect(getAuthErrorMessage('INVITE_EMAIL_MISMATCH')).toBe(
      'This invite is for a different email address.',
    );
  });

  it('maps BANNED_USER to banned copy', () => {
    expect(getAuthErrorMessage('BANNED_USER')).toBe(
      'Your access to the family dashboard has been removed.',
    );
  });

  it('maps lower-case codes the same as upper-case', () => {
    expect(getAuthErrorMessage('invite_used')).toBe(getAuthErrorMessage('INVITE_USED'));
    expect(getAuthErrorMessage(' banned_user ')).toBe(AUTH_COPY.banned);
  });

  it.each(['unable_to_create_user', '', null, undefined])(
    'returns generic copy for unknown code %p',
    (code) => {
      expect(getAuthErrorMessage(code)).toBe(GENERIC);
    },
  );

  it('returns the supplied fallback for unknown codes', () => {
    expect(getAuthErrorMessage('unable_to_create_user', 'Something else.')).toBe('Something else.');
    expect(getAuthErrorMessage(null, 'Fallback.')).toBe('Fallback.');
  });

  it('never returns the raw code for unknown input', () => {
    expect(getAuthErrorMessage('USER_ALREADY_EXISTS')).not.toContain('USER_ALREADY_EXISTS');
  });
});

describe('isRateLimitedError (AUTHZ-08)', () => {
  it('has the locked UI-SPEC copy', () => {
    expect(AUTH_COPY.rateLimited).toBe('Too many attempts. Wait a moment, then try again.');
  });

  it('is true only for status 429', () => {
    expect(isRateLimitedError({ status: 429 })).toBe(true);
    expect(isRateLimitedError({ status: 401 })).toBe(false);
    expect(isRateLimitedError({})).toBe(false);
    expect(isRateLimitedError(null)).toBe(false);
    expect(isRateLimitedError(undefined)).toBe(false);
  });
});

describe('AUTH_ERROR_CODES', () => {
  it('every code is space-free upper snake case', () => {
    for (const value of Object.values(AUTH_ERROR_CODES)) {
      expect(value).toMatch(/^[A-Z_]+$/);
    }
  });

  it('keys equal values', () => {
    for (const [key, value] of Object.entries(AUTH_ERROR_CODES)) {
      expect(key).toBe(value);
    }
  });

  it('defines all phase codes', () => {
    expect(Object.keys(AUTH_ERROR_CODES).sort()).toEqual(
      [
        'ADMIN_ENDPOINTS_DISABLED',
        'BANNED_USER',
        'EMAIL_NOT_VERIFIED',
        'INVALID_EMAIL',
        'INVALID_TOKEN',
        'ACCOUNT_NOT_LINKED',
        'PASSWORD_TOO_LONG',
        'PASSWORD_TOO_SHORT',
        'TOKEN_EXPIRED',
        'INVITE_EMAIL_MISMATCH',
        'INVITE_EXPIRED',
        'INVITE_REQUIRED',
        'INVITE_USED',
      ].sort(),
    );
  });
});

describe('phase 45 copy and mappers', () => {
  const exact: Record<string, string> = {
    sendFailed: "We couldn't send that email. Wait a moment, then try again.",
    verifyFirstGoogle: 'Verify your email first, then sign in with Google.',
    verifyLinkInvalid: 'This verification link is invalid or has expired. Sign in to get a new one.',
    resetLinkInvalid: 'This reset link is invalid or has expired. Links last 1 hour.',
    googleFailed: "Google sign-in didn't work. Try again, or use your email and password.",
    resent: 'Another link is on its way.',
    passwordUpdated: 'Password updated. Sign in with your new password.',
    emailVerified: 'Your email is verified. Sign in to continue.',
    invalidEmail: 'Enter a valid email address.',
    passwordTooShort: 'Use at least 8 characters.',
    passwordTooLong: 'That password is too long.',
    resetFailed: 'Something went wrong. Try again.',
  };

  for (const [key, text] of Object.entries(exact)) {
    it(`AUTH_COPY.${key} has the exact UI-SPEC text`, () => {
      expect((AUTH_COPY as Record<string, string>)[key]).toBe(text);
    });
  }

  it('every AUTH_COPY value is non-empty with no exclamation mark', () => {
    for (const value of Object.values(AUTH_COPY)) {
      expect(value.length).toBeGreaterThan(0);
      expect(value).not.toContain('!');
    }
  });

  it('maps ACCOUNT_NOT_LINKED in any case to verifyFirstGoogle', () => {
    expect(getAuthErrorMessage('ACCOUNT_NOT_LINKED')).toBe(AUTH_COPY.verifyFirstGoogle);
    expect(getAuthErrorMessage('account_not_linked')).toBe(AUTH_COPY.verifyFirstGoogle);
  });

  it('maps INVALID_TOKEN and TOKEN_EXPIRED to verifyLinkInvalid', () => {
    expect(getAuthErrorMessage('INVALID_TOKEN')).toBe(AUTH_COPY.verifyLinkInvalid);
    expect(getAuthErrorMessage('TOKEN_EXPIRED')).toBe(AUTH_COPY.verifyLinkInvalid);
  });

  it.each([
    'unable_to_link_account',
    'email_does_not_match',
    'account_already_linked_to_different_user',
    'email_not_found',
    'email_not_verified',
    'access_denied',
    'state_mismatch',
    'invalid_callback_request',
    'state_not_found',
    'internal_server_error',
    'unable_to_create_user',
    'no_code',
    'invalid_code',
    'unable_to_get_user_info',
    '',
    null,
    undefined,
  ])('getLoginErrorMessage defaults %p to googleFailed', (code) => {
    expect(getLoginErrorMessage(code)).toBe(AUTH_COPY.googleFailed);
  });

  it('getLoginErrorMessage keeps invite and banned mappings and never echoes unknown codes', () => {
    expect(getLoginErrorMessage('INVITE_REQUIRED')).toBe(AUTH_COPY.inviteOnly);
    expect(getLoginErrorMessage('BANNED_USER')).toBe(AUTH_COPY.banned);
    expect(getLoginErrorMessage('SOME_RAW_CODE')).not.toContain('SOME_RAW_CODE');
  });

  it('getAuthErrorMessage(access_denied) still defaults to inviteOnly for /signup', () => {
    expect(getAuthErrorMessage('access_denied')).toBe(AUTH_COPY.inviteOnly);
  });

  it('unverifiedMessage names the address and 24 hours', () => {
    expect(unverifiedMessage('kid@example.com')).toBe(
      'Verify your email to sign in. We just sent a new link to kid@example.com. It expires in 24 hours.',
    );
  });
});

describe('SIGNUP_ALERT_CODES', () => {
  it('holds only invite/banned codes, never OAuth provider errors', () => {
    expect([...SIGNUP_ALERT_CODES].sort()).toEqual(
      ['BANNED_USER', 'INVITE_EMAIL_MISMATCH', 'INVITE_EXPIRED', 'INVITE_REQUIRED', 'INVITE_USED'].sort(),
    );
    for (const code of ['ACCESS_DENIED', 'STATE_MISMATCH', 'INVALID_CODE', 'UNABLE_TO_GET_USER_INFO']) {
      expect(SIGNUP_ALERT_CODES.has(code)).toBe(false);
    }
  });

  it('INVITE_REFUSAL_CODES are the used/expired/no-invite codes, all branded alerts', () => {
    expect([...INVITE_REFUSAL_CODES].sort()).toEqual(
      ['INVITE_EXPIRED', 'INVITE_REQUIRED', 'INVITE_USED'].sort(),
    );
    for (const code of INVITE_REFUSAL_CODES) expect(SIGNUP_ALERT_CODES.has(code)).toBe(true);
    expect(INVITE_REFUSAL_CODES.has('INVITE_EMAIL_MISMATCH')).toBe(false);
  });

  it('normalizeAuthErrorCode trims and upper-cases', () => {
    expect(normalizeAuthErrorCode(' invite_used ')).toBe('INVITE_USED');
    expect(normalizeAuthErrorCode(null)).toBe('');
    expect(normalizeAuthErrorCode(undefined)).toBe('');
  });
});
