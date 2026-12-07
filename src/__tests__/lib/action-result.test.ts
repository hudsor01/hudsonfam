import { describe, it, expect } from 'vitest';
import {
  ACTION_ERROR_CODES,
  ACTION_ERROR_COPY,
  INVITE_EMAIL_ERROR,
  PERMISSION_DENIED_MESSAGE,
  actionError,
  actionErrorMessage,
  actionOk,
} from '@/lib/action-result';
import { FEATURED_FULL_MESSAGE } from '@/lib/featured';

const FALLBACK = 'Failed';

describe('ACTION_ERROR_CODES', () => {
  it('keys equal their values', () => {
    for (const [key, value] of Object.entries(ACTION_ERROR_CODES)) {
      expect(value).toBe(key);
    }
  });

  it('contains every expected code', () => {
    expect(Object.keys(ACTION_ERROR_CODES).sort()).toEqual(
      [
        'PERMISSION_DENIED',
        'FEATURED_FULL',
        'NOT_FOUND',
        'INVALID_INPUT',
        'TITLE_REQUIRED',
        'COVER_NOT_IN_COLLECTION',
        'INVITE_EMAIL_INVALID',
        'OWNER_ACCOUNT_LOCKED',
        'SELF_ACCOUNT_LOCKED',
      ].sort(),
    );
  });
});

describe('actionOk / actionError', () => {
  it('actionOk() returns { ok: true }', () => {
    expect(actionOk()).toEqual({ ok: true });
  });

  it('actionOk(data) spreads data', () => {
    expect(actionOk({ token: 't' })).toEqual({ ok: true, token: 't' });
  });

  it('actionError(code) returns { ok: false, error: code }', () => {
    expect(actionError('NOT_FOUND')).toEqual({ ok: false, error: 'NOT_FOUND' });
  });
});

describe('copy constants', () => {
  it('PERMISSION_DENIED_MESSAGE matches UI-SPEC', () => {
    expect(PERMISSION_DENIED_MESSAGE).toBe(
      "You don't have permission to do that. Ask Richard if you need access.",
    );
  });

  it('INVITE_EMAIL_ERROR matches UI-SPEC', () => {
    expect(INVITE_EMAIL_ERROR).toBe('Enter the email address this invite is for.');
  });

  it('FEATURED_FULL_MESSAGE matches UI-SPEC', () => {
    expect(FEATURED_FULL_MESSAGE).toBe('Featured is full (9 photos max).');
  });

  it('NOT_FOUND and INVALID_INPUT have no copy entry', () => {
    expect(ACTION_ERROR_COPY.NOT_FOUND).toBeUndefined();
    expect(ACTION_ERROR_COPY.INVALID_INPUT).toBeUndefined();
  });
});

describe('actionErrorMessage', () => {
  it('maps PERMISSION_DENIED', () => {
    expect(actionErrorMessage('PERMISSION_DENIED', FALLBACK)).toBe(
      "You don't have permission to do that. Ask Richard if you need access.",
    );
  });

  it('maps FEATURED_FULL', () => {
    expect(actionErrorMessage('FEATURED_FULL', FALLBACK)).toBe('Featured is full (9 photos max).');
  });

  it('maps INVITE_EMAIL_INVALID', () => {
    expect(actionErrorMessage('INVITE_EMAIL_INVALID', FALLBACK)).toBe(
      'Enter the email address this invite is for.',
    );
  });

  it('maps OWNER_ACCOUNT_LOCKED and SELF_ACCOUNT_LOCKED', () => {
    expect(actionErrorMessage('OWNER_ACCOUNT_LOCKED', FALLBACK)).toBe(
      "The owner account can't be changed.",
    );
    expect(actionErrorMessage('SELF_ACCOUNT_LOCKED', FALLBACK)).toBe(
      "You can't change your own account.",
    );
  });

  it('maps TITLE_REQUIRED and COVER_NOT_IN_COLLECTION', () => {
    expect(actionErrorMessage('TITLE_REQUIRED', FALLBACK)).toBe('Title is required');
    expect(actionErrorMessage('COVER_NOT_IN_COLLECTION', FALLBACK)).toBe(
      'Cover photo must be in this collection',
    );
  });

  it('returns the fallback for NOT_FOUND', () => {
    expect(actionErrorMessage('NOT_FOUND', FALLBACK)).toBe(FALLBACK);
  });

  it('returns the fallback for null', () => {
    expect(actionErrorMessage(null, FALLBACK)).toBe(FALLBACK);
  });

  it.each(['INVALID_INPUT', 'SOMETHING_ELSE', '', undefined, 'toString', '__proto__'])(
    'returns the fallback for %s (never the raw code)',
    (code) => {
      expect(actionErrorMessage(code, FALLBACK)).toBe(FALLBACK);
    },
  );
});
