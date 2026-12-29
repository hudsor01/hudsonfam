import { describe, it, expect } from 'vitest';
import { UPLOAD_COPY } from '@/lib/upload-constants';
import {
  ACTION_ERROR_CODES,
  ACTION_ERROR_COPY,
  ACTION_FALLBACK_MESSAGE,
  FIELD_TOO_LONG_MESSAGE,
  INVITE_EMAIL_ERROR,
  PERMISSION_DENIED_MESSAGE,
  actionError,
  actionErrorMessage,
  actionOk,
} from '@/lib/action-result';
import { PHOTO_ID_LIST_MAX } from '@/lib/schemas';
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
        'TOO_MANY_TO_REORDER',
        'TITLE_REQUIRED',
        'COVER_NOT_IN_COLLECTION',
        'INVITE_EMAIL_INVALID',
        'INVITE_IN_USE',
        'OWNER_ACCOUNT_LOCKED',
        'SELF_ACCOUNT_LOCKED',
        'FIELD_TOO_LONG',
        'DESCRIPTION_TOO_LONG',
        'SLUG_TAKEN',
        'SLUG_RESERVED',
        'CONCURRENT_CHANGE',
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

  it('TOO_MANY_TO_REORDER copy names the limit and does not say Refresh', () => {
    const copy = actionErrorMessage('TOO_MANY_TO_REORDER', FALLBACK);
    expect(copy).toContain(PHOTO_ID_LIST_MAX.toLocaleString('en-US'));
    expect(copy).not.toContain('Refresh');
  });

  // 50 IN-06: the memorial is not an album, so the copy must hold for both.
  it('TOO_MANY_TO_REORDER copy fits albums and the memorial (no album-only advice)', () => {
    const copy = actionErrorMessage('TOO_MANY_TO_REORDER', FALLBACK);
    expect(copy).not.toMatch(/album/i);
    expect(copy).toBe(
      `There are more than ${PHOTO_ID_LIST_MAX.toLocaleString('en-US')} photos here, which is too many to reorder at once.`,
    );
  });

  it('PHOTO_ID_LIST_MAX lives in a leaf module that schemas re-exports (no import cycle)', async () => {
    const fs = await import('node:fs');
    const leaf = fs.readFileSync('src/lib/photo-limits.ts', 'utf8');
    expect(leaf).not.toMatch(/^\s*import\s/m);
    expect(leaf).not.toMatch(/^["']use (client|server)["']/m);
    const limits = await import('@/lib/photo-limits');
    expect(PHOTO_ID_LIST_MAX).toBe(limits.PHOTO_ID_LIST_MAX);
  });

  it('CONCURRENT_CHANGE copy says nothing was saved and to try again', () => {
    const copy = actionErrorMessage('CONCURRENT_CHANGE', FALLBACK);
    expect(copy).toContain("didn't go through");
    expect(copy).toContain('Try again');
  });

  it('every code has a copy entry', () => {
    for (const code of Object.keys(ACTION_ERROR_CODES)) {
      expect(ACTION_ERROR_COPY[code as keyof typeof ACTION_ERROR_CODES]).toBeTruthy();
    }
  });

  it('ACTION_FALLBACK_MESSAGE, FIELD_TOO_LONG_MESSAGE and UPLOAD_COPY.invalidFields match UI-SPEC', () => {
    expect(ACTION_FALLBACK_MESSAGE).toBe('Something went wrong. Try again.');
    expect(FIELD_TOO_LONG_MESSAGE).toBe('That text is too long. Shorten it and try again.');
    expect(UPLOAD_COPY.invalidFields).toBe(
      "Couldn't upload this photo. Check its details, then try again.",
    );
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

  it('maps INVALID_INPUT, NOT_FOUND, FIELD_TOO_LONG and SLUG_TAKEN to UI-SPEC copy', () => {
    expect(actionErrorMessage('INVALID_INPUT', FALLBACK)).toBe(
      "That didn't look right. Refresh the page and try again.",
    );
    expect(actionErrorMessage('NOT_FOUND', FALLBACK)).toBe(
      'That item no longer exists. Refresh the page and try again.',
    );
    expect(actionErrorMessage('FIELD_TOO_LONG', FALLBACK)).toBe(
      'That text is too long. Shorten it and try again.',
    );
    expect(actionErrorMessage('SLUG_TAKEN', FALLBACK)).toBe(
      'An album with that name already exists. Try a different title.',
    );
  });

  it('maps SLUG_RESERVED to UI-SPEC copy (DATA-03)', () => {
    expect(actionErrorMessage('SLUG_RESERVED', FALLBACK)).toBe(
      'That title is reserved for a site page. Choose a different title.',
    );
  });

  it('returns the fallback for null', () => {
    expect(actionErrorMessage(null, FALLBACK)).toBe(FALLBACK);
  });

  it.each(['SOMETHING_ELSE', '', undefined, 'toString', '__proto__'])(
    'returns the fallback for %s (never the raw code)',
    (code) => {
      expect(actionErrorMessage(code, FALLBACK)).toBe(FALLBACK);
    },
  );
});
