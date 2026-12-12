import { describe, it, expect } from 'vitest';
import {
  AUTH_ERROR_CODES,
  AUTH_COPY,
  INVITE_REFUSAL_CODES,
  SIGNUP_ALERT_CODES,
  getAuthErrorMessage,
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
        'INVITE_EMAIL_MISMATCH',
        'INVITE_EXPIRED',
        'INVITE_REQUIRED',
        'INVITE_USED',
      ].sort(),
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
